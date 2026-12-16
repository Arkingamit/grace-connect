import mongoose, { Schema, Document, Model } from 'mongoose';
import { UserRole, MemberStatus } from '@/lib/types'; // We'll need to create this types file

export interface IUser extends Document {
  firstName: string;
  middleName?: string;
  lastName: string;
  name: string; // Virtual or stored for easy access (firstName + lastName)
  gender?: 'male' | 'female';
  birthday?: string;
  maritalStatus?: 'single' | 'married';
  marriageDate?: string;
  campusId?: string;
  /** Real campus a Core (All Campuses) leader belongs to, used for audience targeting. */
  homeCampusId?: string;
  email: string;
  phone?: string;
  whatsapp?: string;
  password?: string;
  role: UserRole;
  status: MemberStatus;
  groups: string[];
  /** Groups a FASL / Core leader leads and broadcasts to. Empty means every group in `groups`. */
  leaderGroups?: string[];
  qrCode?: string;
  avatar?: string;
  familyMemberId?: mongoose.Types.ObjectId;
  parentAccountId?: mongoose.Types.ObjectId;
  parentRelation?: string;
  isLinkedProfile: boolean;
  permissions: string[];
  createdBy?: mongoose.Types.ObjectId;
  rejectionReason?: string;
  rejectionNote?: string;
  rejectedAt?: Date | null;
  dismissedNotificationIds?: string[];
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    firstName: { type: String, required: true },
    middleName: { type: String, default: '' },
    lastName: { type: String, required: true },
    name: { type: String, required: true },
    gender: { type: String, enum: ['male', 'female'] },
    birthday: { type: String },
    maritalStatus: { type: String, enum: ['single', 'married'] },
    marriageDate: { type: String },
    campusId: { type: String, default: '' },
    homeCampusId: { type: String, default: '' },
    email: { type: String, required: true, unique: true, lowercase: true },
    phone: { type: String },
    whatsapp: { type: String },
    password: { type: String }, // Optional for dummy users initially created by admin
    role: { 
      type: String, 
      enum: ['member', 'group_leader', 'campus_leader', 'admin', 'super_admin', 'it_team'],
      default: 'member'
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'approved'
    },
    groups: [{ type: String }],
    leaderGroups: [{ type: String }],
    qrCode: { type: String },
    avatar: { type: String, default: '' },
    familyMemberId: { type: Schema.Types.ObjectId, ref: 'User' },
    parentAccountId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    parentRelation: { type: String, default: '' },
    isLinkedProfile: { type: Boolean, default: false },
    permissions: [{ type: String }],
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    rejectionReason: { type: String, default: '' },
    rejectionNote: { type: String, default: '' },
    rejectedAt: { type: Date, default: null },
    dismissedNotificationIds: [{ type: String }],
  },
  { timestamps: true }
);

// Indexes for admin filtering and approval workflow
UserSchema.index({ campusId: 1 });
UserSchema.index({ status: 1 });
UserSchema.index({ role: 1 });
UserSchema.index({ campusId: 1, status: 1 });
UserSchema.index({ createdAt: -1 });
UserSchema.index({ parentAccountId: 1 });

// Prevent mongoose from recompiling the model upon hot reload
const User: Model<IUser> = mongoose.models.User || mongoose.model<IUser>('User', UserSchema);

export default User;
