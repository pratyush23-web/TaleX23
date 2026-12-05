const mongoose = require('mongoose');
const { buildPairKey, extractId } = require('./Connection');

const ConversationSchema = new mongoose.Schema(
  {
    participants: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      validate: {
        validator(arr) {
          return (
            Array.isArray(arr) &&
            arr.length === 2 &&
            extractId(arr[0]) !== extractId(arr[1])
          );
        },
        message: 'A conversation must have exactly two distinct participants',
      },
      required: true,
    },
    participantKey: {
      type: String,
      required: true,
      unique: true,
    },
    connection: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Connection',
      default: null,
    },
    skillTopic: {
      type: String,
      trim: true,
      default: 'Skill Exchange Chat',
    },
    lastMessage: {
      text: { type: String, default: '' },
      sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      timestamp: { type: Date, default: null },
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

ConversationSchema.pre('validate', function setParticipantKey(next) {
  if (Array.isArray(this.participants) && this.participants.length === 2) {
    this.participantKey = buildPairKey(this.participants[0], this.participants[1]);
  }
  next();
});

ConversationSchema.index({ participants: 1, updatedAt: -1 });

const Conversation = mongoose.model('Conversation', ConversationSchema);

module.exports = Conversation;
