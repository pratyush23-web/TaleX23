const mongoose = require('mongoose');

const SESSION_STATUSES = ['pending', 'scheduled', 'completed', 'cancelled'];

const SessionSchema = new mongoose.Schema(
  {
    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Teacher is required'],
    },
    learner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Learner is required'],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    skill: {
      type: String,
      required: [true, 'Skill is required'],
      trim: true,
      maxlength: [100, 'Skill cannot exceed 100 characters'],
    },
    skillEmoji: {
      type: String,
      default: '✨',
    },
    title: {
      type: String,
      trim: true,
      maxlength: [140, 'Title cannot exceed 140 characters'],
      default: '',
    },
    date: {
      type: String,
      required: [true, 'Session date is required (YYYY-MM-DD)'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'],
    },
    time: {
      type: String,
      required: [true, 'Session time is required (HH:MM)'],
      match: [/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be in HH:MM (24-hour) format'],
    },
    scheduledAt: {
      type: Date,
      required: true,
    },
    duration: {
      type: Number,
      required: [true, 'Duration in minutes is required'],
      min: [15, 'Session duration must be at least 15 minutes'],
      max: [360, 'Session duration cannot exceed 360 minutes'],
      default: 60,
    },
    meetingLink: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator(val) {
          if (!val) return true;
          try {
            const parsed = new URL(val);
            return parsed.protocol === 'http:' || parsed.protocol === 'https:';
          } catch {
            return false;
          }
        },
        message: 'Meeting link must be a valid http:// or https:// URL',
      },
    },
    format: {
      type: String,
      trim: true,
      default: 'Video Call',
    },
    note: {
      type: String,
      trim: true,
      maxlength: [500, 'Note cannot exceed 500 characters'],
      default: '',
    },
    status: {
      type: String,
      enum: {
        values: SESSION_STATUSES,
        message: 'Status must be pending, scheduled, completed, or cancelled',
      },
      default: 'scheduled',
    },
    confirmedBy: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
    completedAt: {
      type: Date,
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

SessionSchema.pre('validate', function validateSession(next) {
  if (this.teacher && this.learner && String(this.teacher) === String(this.learner)) {
    this.invalidate('learner', 'Teacher and learner must be different users');
  }
  if (this.date && this.time) {
    const parsed = new Date(`${this.date}T${this.time}:00`);
    if (!Number.isNaN(parsed.getTime())) {
      this.scheduledAt = parsed;
    }
  }
  if (!this.title && this.skill) {
    this.title = `${this.skill} Session`;
  }
  next();
});

SessionSchema.index({ teacher: 1, status: 1, scheduledAt: 1 });
SessionSchema.index({ learner: 1, status: 1, scheduledAt: 1 });

const Session = mongoose.model('Session', SessionSchema);

module.exports = {
  Session,
  SESSION_STATUSES,
};
