import mongoose from 'mongoose';
import webpush from 'web-push';
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import connectToDatabase from '@/lib/db';
import PushSubscriptionModel from '@/models/PushSubscription';
import User from '@/models/User';
import { getNotificationDeepLink } from '@/lib/notification-links';

// Configure VAPID once at module level
const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '';
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || '';

if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(
    'mailto:graceconnect@church.org',
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY
  );
}

// Initialize Firebase Admin (for native FCM) if configured
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID;
const FIREBASE_CLIENT_EMAIL = process.env.FIREBASE_CLIENT_EMAIL;
const FIREBASE_PRIVATE_KEY = process.env.FIREBASE_PRIVATE_KEY;

if (FIREBASE_PROJECT_ID && FIREBASE_CLIENT_EMAIL && FIREBASE_PRIVATE_KEY && getApps().length === 0) {
  initializeApp({
    credential: cert({
      projectId: FIREBASE_PROJECT_ID,
      clientEmail: FIREBASE_CLIENT_EMAIL,
      privateKey: FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'), // handle newlines in env
    }),
  });
}

export interface PushPayload {
  title: string;
  body: string;
  type?: string;
  url?: string;
  tag?: string;
  sourceId?: string;
}

/**
 * Send push notifications to all subscriptions matching the given
 * campus/group targeting. Failed/expired subscriptions are cleaned up
 * automatically.
 */
type PushAudienceOptions = {
  excludeCampuses?: string[];
  excludeGroups?: string[];
  /** Hide this alert from members who registered after the content was published. */
  publishedAt?: Date;
};

function registeredAtOf(user: { _id?: unknown; createdAt?: Date | string }) {
  if (user.createdAt) {
    const registered = new Date(user.createdAt);
    if (!Number.isNaN(registered.getTime())) return registered;
  }
  const id = user._id ? String(user._id) : '';
  if (id && mongoose.Types.ObjectId.isValid(id)) {
    return new mongoose.Types.ObjectId(id).getTimestamp();
  }
  return null;
}

function memberCampus(user: { campusId?: string; homeCampusId?: string }) {
  if (user.campusId === 'global' && user.homeCampusId) return user.homeCampusId;
  return user.campusId || '';
}

function memberMatchesAudience(
  user: { campusId?: string; homeCampusId?: string; groups?: string[] },
  targetCampuses: string[],
  targetGroups: string[],
  excludeCampuses: string[],
  excludeGroups: string[]
) {
  const campus = memberCampus(user);
  const campuses = targetCampuses.length ? targetCampuses : ['all'];
  if (!campuses.includes('all') && campus && !campuses.includes(campus)) return false;
  if (campus && excludeCampuses.includes(campus)) return false;

  const groups = user.groups || [];
  if (excludeGroups.some((group) => groups.includes(group))) return false;
  if (targetGroups.length > 0 && !targetGroups.includes('all')) {
    if (!targetGroups.some((group) => groups.includes(group))) return false;
  }
  return true;
}

export async function sendPushToTargeted(
  payload: PushPayload,
  targetCampuses: string[] = ['all'],
  targetGroups: string[] = [],
  options: PushAudienceOptions = {}
): Promise<void> {
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    console.warn('[push] VAPID keys not configured — skipping push');
    return;
  }

  try {
    await connectToDatabase();

    const excludeCampuses = options.excludeCampuses || [];
    const excludeGroups = options.excludeGroups || [];
    const publishedAt = options.publishedAt;
    const approvedUsers = await User.find({ status: 'approved' })
      .select('_id campusId homeCampusId groups createdAt')
      .lean();
    const eligibleIds = approvedUsers
      .filter((user) => {
        if (!memberMatchesAudience(user, targetCampuses, targetGroups, excludeCampuses, excludeGroups)) return false;
        if (!publishedAt) return true;
        const registered = registeredAtOf(user);
        return !!registered && registered.getTime() < publishedAt.getTime();
      })
      .map((user) => String(user._id));

    if (eligibleIds.length === 0) return;

    const subscriptions = await PushSubscriptionModel.find({ userId: { $in: eligibleIds } }).lean();

    if (subscriptions.length === 0) return;

    const finalUrl = payload.url || (payload.type ? getNotificationDeepLink(payload.type, payload.sourceId) : '');
    const resolvedPayload = { ...payload, url: finalUrl };
    const payloadStr = JSON.stringify(resolvedPayload);
    const expiredWebEndpoints: string[] = [];
    const expiredFcmTokens: string[] = [];

    // Fan-out: send to all matching subscriptions in parallel
    const results = await Promise.allSettled(
      subscriptions.map(async (sub) => {
        try {
          if (sub.platform === 'web' && sub.endpoint && sub.keys) {
            // Web Push
            await webpush.sendNotification(
              {
                endpoint: sub.endpoint,
                keys: {
                  p256dh: sub.keys.p256dh,
                  auth: sub.keys.auth,
                },
              },
              payloadStr,
              { TTL: 60 * 60 } // 1-hour TTL
            );
          } else if ((sub.platform === 'android' || sub.platform === 'ios') && sub.fcmToken) {
            // Native FCM
            if (getApps().length === 0) return; // Skip if FCM not configured

            await getMessaging().send({
              token: sub.fcmToken,
              notification: {
                title: payload.title,
                body: payload.body,
              },
              android: {
                notification: {
                  icon: 'ic_stat_icon',
                  color: '#810008',
                },
              },
              apns: {
                headers: {
                  'apns-push-type': 'alert',
                  'apns-priority': '10',
                },
                payload: {
                  aps: {
                    alert: {
                      title: payload.title,
                      body: payload.body,
                    },
                    sound: 'default',
                    'content-available': 1,
                  },
                },
              },
              data: {
                type: payload.type || 'system',
                url: finalUrl,
                tag: payload.tag || '',
                sourceId: payload.sourceId || '',
              },
            });
          }
        } catch (err: any) {
          console.error(`[push] Failed sending to ${sub.platform} user=${sub.userId}:`, err?.code || err?.message || err);
          // Web Push expiration
          if (sub.platform === 'web' && (err.statusCode === 404 || err.statusCode === 410)) {
            expiredWebEndpoints.push(sub.endpoint!);
          }
          // FCM expiration
          else if (
            err.code === 'messaging/invalid-registration-token' ||
            err.code === 'messaging/registration-token-not-registered'
          ) {
            expiredFcmTokens.push(sub.fcmToken!);
          }
        }
      })
    );

    // Clean up expired subscriptions
    if (expiredWebEndpoints.length > 0) {
      await PushSubscriptionModel.deleteMany({
        endpoint: { $in: expiredWebEndpoints },
      });
    }
    if (expiredFcmTokens.length > 0) {
      await PushSubscriptionModel.deleteMany({
        fcmToken: { $in: expiredFcmTokens },
      });
    }

    const sent = results.filter((r) => r.status === 'fulfilled').length;
    const failed = results.filter((r) => r.status === 'rejected').length;
    if (sent > 0 || failed > 0) {
      console.log(`[push] Sent ${sent}, failed ${failed}, cleaned ${expiredWebEndpoints.length + expiredFcmTokens.length}`);
    }
  } catch (error) {
    console.error('[push] Error sending push notifications:', error);
  }
}

/**
 * Send push notifications to specific user IDs.
 */
export async function sendPushToUsers(
  payload: PushPayload,
  userIds: string[]
): Promise<void> {
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    console.warn('[push] VAPID keys not configured — skipping push');
    return;
  }

  if (userIds.length === 0) return;

  try {
    await connectToDatabase();

    const subscriptions = await PushSubscriptionModel.find({
      userId: { $in: userIds },
    }).lean();

    if (subscriptions.length === 0) return;

    const finalUrl = payload.url || (payload.type ? getNotificationDeepLink(payload.type, payload.sourceId) : '');
    const resolvedPayload = { ...payload, url: finalUrl };
    const payloadStr = JSON.stringify(resolvedPayload);
    const expiredWebEndpoints: string[] = [];
    const expiredFcmTokens: string[] = [];

    const results = await Promise.allSettled(
      subscriptions.map(async (sub) => {
        try {
          if (sub.platform === 'web' && sub.endpoint && sub.keys) {
            await webpush.sendNotification(
              {
                endpoint: sub.endpoint,
                keys: {
                  p256dh: sub.keys.p256dh,
                  auth: sub.keys.auth,
                },
              },
              payloadStr,
              { TTL: 60 * 60 }
            );
          } else if ((sub.platform === 'android' || sub.platform === 'ios') && sub.fcmToken) {
            if (getApps().length === 0) return;

            await getMessaging().send({
              token: sub.fcmToken,
              notification: {
                title: payload.title,
                body: payload.body,
              },
              android: {
                notification: {
                  icon: 'ic_stat_icon',
                  color: '#810008',
                },
              },
              apns: {
                headers: {
                  'apns-push-type': 'alert',
                  'apns-priority': '10',
                },
                payload: {
                  aps: {
                    alert: {
                      title: payload.title,
                      body: payload.body,
                    },
                    sound: 'default',
                    'content-available': 1,
                  },
                },
              },
              data: {
                type: payload.type || 'system',
                url: finalUrl,
                tag: payload.tag || '',
                sourceId: payload.sourceId || '',
              },
            });
          }
        } catch (err: any) {
          console.error(`[push] Failed sending to ${sub.platform} user=${sub.userId}:`, err?.code || err?.message || err);
          if (sub.platform === 'web' && (err.statusCode === 404 || err.statusCode === 410)) {
            expiredWebEndpoints.push(sub.endpoint!);
          } else if (
            err.code === 'messaging/invalid-registration-token' ||
            err.code === 'messaging/registration-token-not-registered'
          ) {
            expiredFcmTokens.push(sub.fcmToken!);
          }
        }
      })
    );

    if (expiredWebEndpoints.length > 0) {
      await PushSubscriptionModel.deleteMany({ endpoint: { $in: expiredWebEndpoints } });
    }
    if (expiredFcmTokens.length > 0) {
      await PushSubscriptionModel.deleteMany({ fcmToken: { $in: expiredFcmTokens } });
    }

    const sent = results.filter((r) => r.status === 'fulfilled').length;
    const failed = results.filter((r) => r.status === 'rejected').length;
    if (sent > 0 || failed > 0) {
      console.log(`[push] Users Push: Sent ${sent}, failed ${failed}, cleaned ${expiredWebEndpoints.length + expiredFcmTokens.length}`);
    }
  } catch (error) {
    console.error('[push] Error sending push to users:', error);
  }
}
