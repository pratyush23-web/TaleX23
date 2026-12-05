const mongoose = require('mongoose');

const NOTIFICATION_TYPES = [
  'connection_request',
  'connection_accepted',
  'new_message',
  'session_scheduled',
  'session_updated',
  'session_cancelled',
  'session_completed',
  'review_received',
];

const NotificationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Recipient user is required'],
      index: true,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    type: {
      type: String,
      enum: {
        values: NOTIFICATION_TYPES,
        message: 'Unsupported notification type',
      },
      required: [true, 'Notification type is required'],
    },
    reference: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    referenceModel: {
      type: String,
      enum: ['Connection', 'Conversation', 'Message', 'Session', 'Review', null],
      default: null,
    },
    title: {
      type: String,
      required: [true, 'Notification title is required'],
      trim: true,
      maxlength: 140,
    },
    message: {
      type: String,
      required: [true, 'Notification message is required'],
      trim: true,
      maxlength: 400,
    },
    emoji: {
      type: String,
      default: '🔔',
    },
    route: {
      type: String,
      default: '/dashboard',
    },
    read: {
      type: Boolean,
      default: false,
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

NotificationSchema.index({ user: 1, read: 1, createdAt: -1 });

const Notification = mongoose.model('Notification', NotificationSchema);

module.exports = {
  Notification,
  NOTIFICATION_TYPES,
};
