import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/db';
import User from '@/models/User';
import AppleAuthSession from '@/models/AppleAuthSession';
import { registerSchema } from '@/lib/validations';
import { preRegistrationDismissedIds } from '@/lib/pre-registration-dismissed';
import { getOAuthPicture } from '@/lib/oauth-picture';
import { verifyAppleIdToken } from '@/lib/apple-auth';
import { verifyGoogleIdToken } from '@/lib/google-auth';
import { createSession } from '@/lib/auth-utils';
import { notifyMemberRequestReviewers } from '@/lib/member-request-notify';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parseResult = registerSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json({ error: parseResult.error.errors[0].message }, { status: 400 });
    }
    const { credential, appleState, provider, firstName, middleName, lastName, gender, birthday, maritalStatus, marriageDate, campusId, phone, whatsapp, familyMemberId } = parseResult.data;

    let email = '';
    let picture: string | undefined;

    if (provider === 'apple' || appleState) {
      let appleToken = credential;
      if (appleState) {
        await connectToDatabase();
        const appleSession = await AppleAuthSession.findOneAndDelete({
          state: appleState,
          intent: 'register',
          status: 'verified',
        });
        if (!appleSession?.identityToken || appleSession.expiresAt.getTime() < Date.now()) {
          return NextResponse.json({ error: 'Apple sign-in expired. Please try again.' }, { status: 400 });
        }
        appleToken = appleSession.identityToken;
      }
      if (!appleToken) {
        return NextResponse.json({ error: 'Apple authentication failed. No ID token received.' }, { status: 400 });
      }
      const payload = await verifyAppleIdToken(appleToken);
      if (!payload || !payload.email || typeof payload.email !== 'string') {
        return NextResponse.json({ error: 'Invalid Apple token or missing email' }, { status: 400 });
      }
      email = payload.email.toLowerCase();
      picture = getOAuthPicture(payload);
    } else {
      if (!credential) {
        return NextResponse.json({ error: 'Google authentication failed. No ID token received.' }, { status: 400 });
      }
      // Verify Google token (accepts web + iOS audiences)
      const payload = await verifyGoogleIdToken(credential);
      if (!payload || !payload.email) {
        return NextResponse.json({ error: 'Invalid Google token or missing email' }, { status: 400 });
      }
      email = payload.email.toLowerCase();
      picture = getOAuthPicture(payload);
    }

    await connectToDatabase();
    
    // A rejected account can apply again with the same email. Pending and
    // approved accounts stay blocked.
    const existingUser = await User.findOne({ email });
    if (existingUser && existingUser.status !== 'rejected') {
      return NextResponse.json({ error: 'This account is already registered. Please log in.' }, { status: 400 });
    }

    const initialDismissedIds = await preRegistrationDismissedIds();
    const profile = {
      firstName,
      middleName: middleName || '',
      lastName,
      name: `${firstName} ${lastName}`,
      gender,
      birthday,
      maritalStatus,
      marriageDate: marriageDate || '',
      campusId,
      email,
      phone,
      whatsapp,
      avatar: picture || existingUser?.avatar || '',
      status: 'pending' as const,
      role: 'member' as const,
      groups: [] as string[],
      permissions: [] as string[],
      homeCampusId: '',
      rejectionReason: '',
      rejectionNote: '',
      rejectedAt: null,
      qrCode: randomUUID(),
    };

    let newUser;
    if (existingUser) {
      existingUser.set(profile);
      if (familyMemberId) existingUser.familyMemberId = familyMemberId as any;
      else existingUser.familyMemberId = undefined;
      await existingUser.save();
      newUser = existingUser;
    } else {
      newUser = await User.create({
        ...profile,
        familyMemberId,
        dismissedNotificationIds: initialDismissedIds,
      });
    }

    try {
      await notifyMemberRequestReviewers(newUser);
    } catch (notifyError) {
      console.error('Failed to notify registration reviewers:', notifyError);
    }

    const token = await createSession(
      String(newUser._id),
      email,
      `${firstName} ${lastName}`,
      'member',
      [],
      'pending',
    );

    return NextResponse.json({
      success: true,
      userId: String(newUser._id),
      qrCode: newUser.qrCode,
      email,
      token,
      message: 'Registration submitted for approval.',
    }, { status: 201 });
  } catch (error: any) {
    console.error('Registration Error:', error);
    return NextResponse.json({ error: 'Failed to register' }, { status: 500 });
  }
}
