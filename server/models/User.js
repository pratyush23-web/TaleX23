const mongoose = require('mongoose');

const SKILL_LEVELS = ['Beginner', 'Intermediate', 'Advanced'];

const UserSkillSchema = new mongoose.Schema(
  {
    skillId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Skill',
      default: null,
    },
    name: {
      type: String,
      required: [true, 'Skill name is required'],
      trim: true,
      maxlength: [80, 'Skill name cannot exceed 80 characters'],
    },
    category: {
      type: String,
      trim: true,
      default: 'General',
    },
    level: {
      type: String,
      enum: {
        values: SKILL_LEVELS,
        message: 'Experience level must be Beginner, Intermediate, or Advanced',
      },
      default: 'Intermediate',
    },
    emoji: {
      type: String,
      default: '✨',
    },
    // Optional tracking fields useful for teaching/learning dashboards
    progress: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    hoursLogged: {
      type: Number,
      min: 0,
      default: 0,
    },
    sessionsTaught: {
      type: Number,
      min: 0,
      default: 0,
    },
  },
  { _id: true }
);

const DEFAULT_GRADIENTS = [
  'linear-gradient(135deg, #8B5CF6, #3B82F6)',
  'linear-gradient(135deg, #F97316, #EAB308)',
  'linear-gradient(135deg, #22C55E, #14B8A6)',
  'linear-gradient(135deg, #F43F5E, #8B5CF6)',
  'linear-gradient(135deg, #6366F1, #3B82F6)',
  'linear-gradient(135deg, #14B8A6, #22C55E)',
];

function computeInitials(name, username, email) {
  const source = (name || username || email || 'TX').trim();
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

const UserSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      trim: true,
      maxlength: [80, 'Name cannot exceed 80 characters'],
      default: '',
    },
    username: {
      type: String,
      trim: true,
      lowercase: true,
      unique: true,
      sparse: true,
      match: [
        /^[a-zA-Z0-9_.]{3,24}$/,
        'Username must be 3-24 characters using letters, numbers, _ or .',
      ],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required'],
      select: false,
    },
    bio: {
      type: String,
      trim: true,
      maxlength: [500, 'Bio cannot exceed 500 characters'],
      default: '',
    },
    collegeOrOrganization: {
      type: String,
      trim: true,
      maxlength: [120, 'College/organization cannot exceed 120 characters'],
      default: '',
    },
    location: {
      city: { type: String, trim: true, default: '' },
      state: { type: String, trim: true, default: '' },
      country: { type: String, trim: true, default: '' },
      formatted: { type: String, trim: true, default: '' },
      coordinates: {
        lat: { type: Number, default: null },
        lng: { type: Number, default: null },
      },
    },
    profileImage: {
      type: String,
      trim: true,
      default: '',
    },
    gradient: {
      type: String,
      default: () =>
        DEFAULT_GRADIENTS[Math.floor(Math.random() * DEFAULT_GRADIENTS.length)],
    },
    teachingSkills: {
      type: [UserSkillSchema],
      default: [],
    },
    learningSkills: {
      type: [UserSkillSchema],
      default: [],
    },
    interests: {
      type: [String],
      default: [],
    },
    learningOptions: {
      type: [String],
      default: ['1-on-1 Video Call'],
    },
    availability: {
      days: {
        type: [String],
        default: [],
      },
      timeSlots: {
        type: [String],
        default: [],
      },
      timezone: {
        type: String,
        trim: true,
        default: 'Asia/Kolkata',
      },
    },
    rating: {
      average: {
        type: Number,
        min: 0,
        max: 5,
        default: 0,
      },
      count: {
        type: Number,
        min: 0,
        default: 0,
      },
    },
    verified: {
      type: Boolean,
      default: false,
    },
    isProfileComplete: {
      type: Boolean,
      default: false,
    },
    isOnline: {
      type: Boolean,
      default: false,
    },
    lastSeenAt: {
      type: Date,
      default: Date.now,
    },
    blockedUsers: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      virtuals: true,
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

UserSchema.virtual('initials').get(function getInitials() {
  return computeInitials(this.name, this.username, this.email);
});

UserSchema.index({ 'teachingSkills.name': 1 });
UserSchema.index({ 'learningSkills.name': 1 });
UserSchema.index({ 'location.city': 1, 'location.country': 1 });

const User = mongoose.model('User', UserSchema);

module.exports = {
  User,
  SKILL_LEVELS,
};
