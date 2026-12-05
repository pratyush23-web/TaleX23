const mongoose = require('mongoose');

const ReviewSchema = new mongoose.Schema(
  {
    session: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Session',
      required: [true, 'Session reference is required'],
    },
    reviewer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Reviewer is required'],
    },
    receiver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Receiver is required'],
    },
    rating: {
      type: Number,
      required: [true, 'Rating is required'],
      min: [1, 'Rating must be between 1 and 5'],
      max: [5, 'Rating must be between 1 and 5'],
    },
    comment: {
      type: String,
      trim: true,
      maxlength: [1000, 'Comment cannot exceed 1000 characters'],
      default: '',
    },
    skill: {
      type: String,
      required: [true, 'Skill is required'],
      trim: true,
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

ReviewSchema.pre('validate', function validateReview(next) {
  if (this.reviewer && this.receiver && String(this.reviewer) === String(this.receiver)) {
    this.invalidate('receiver', 'You cannot review yourself');
  }
  next();
});

// Prevent duplicate reviews for the same session by the same reviewer
ReviewSchema.index({ session: 1, reviewer: 1 }, { unique: true });
ReviewSchema.index({ receiver: 1, createdAt: -1 });

const Review = mongoose.model('Review', ReviewSchema);

module.exports = Review;
