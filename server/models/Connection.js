const mongoose = require('mongoose');

const CONNECTION_STATUSES = ['pending', 'accepted', 'rejected'];
const REQUEST_TYPES = ['Skill Exchange', 'Paid Learning'];

function buildPairKey(userA, userB) {
  return [String(userA), String(userB)].sort().join(':');
}

const ConnectionSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Sender is required'],
    },
    receiver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Receiver is required'],
    },
    pairKey: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: {
        values: CONNECTION_STATUSES,
        message: 'Status must be pending, accepted, or rejected',
      },
      default: 'pending',
    },
    requestType: {
      type: String,
      enum: REQUEST_TYPES,
      default: 'Skill Exchange',
    },
    skillToLearn: {
      type: String,
      trim: true,
      default: '',
    },
    skillToTeach: {
      type: String,
      trim: true,
      default: '',
    },
    learningOption: {
      type: String,
      trim: true,
      default: '1-on-1 Video Call',
    },
    message: {
      type: String,
      trim: true,
      maxlength: [500, 'Connection message cannot exceed 500 characters'],
      default: '',
    },
    respondedAt: {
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

ConnectionSchema.pre('validate', function validateConnection(next) {
  if (this.sender && this.receiver) {
    if (String(this.sender) === String(this.receiver)) {
      this.invalidate('receiver', 'You cannot send a connection request to yourself');
    }
    this.pairKey = buildPairKey(this.sender, this.receiver);
  }
  next();
});

// Prevent duplicate pending or accepted connections in either direction
ConnectionSchema.index(
  { pairKey: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['pending', 'accepted'] } },
  }
);
ConnectionSchema.index({ sender: 1, status: 1, createdAt: -1 });
ConnectionSchema.index({ receiver: 1, status: 1, createdAt: -1 });

const Connection = mongoose.model('Connection', ConnectionSchema);

module.exports = {
  Connection,
  CONNECTION_STATUSES,
  buildPairKey,
};
