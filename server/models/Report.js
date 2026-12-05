const mongoose = require('mongoose');

const REPORT_REASONS = [
  'Spam or fake profile',
  'Harassment or inappropriate behavior',
  'Misrepresented skills',
  'No-show or ghosting',
  'Safety concern',
  'Other',
];

const ReportSchema = new mongoose.Schema(
  {
    reporter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    reportedUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    reason: {
      type: String,
      required: [true, 'Report reason is required'],
      trim: true,
      maxlength: 120,
    },
    details: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    status: {
      type: String,
      enum: ['open', 'reviewed'],
      default: 'open',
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

ReportSchema.index({ reporter: 1, reportedUser: 1, createdAt: -1 });

const Report = mongoose.model('Report', ReportSchema);

module.exports = {
  Report,
  REPORT_REASONS,
};
