const mongoose = require('mongoose');

const SkillSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Skill name is required'],
      trim: true,
      maxlength: [80, 'Skill name cannot exceed 80 characters'],
    },
    category: {
      type: String,
      required: [true, 'Skill category is required'],
      trim: true,
      default: 'General',
    },
    aliases: {
      type: [String],
      default: [],
    },
    standardizedId: {
      type: String,
      required: [true, 'Standardized identifier is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    emoji: {
      type: String,
      default: '✨',
    },
    isCustom: {
      type: Boolean,
      default: false,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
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

SkillSchema.index({ name: 'text', aliases: 'text', category: 1 });

const Skill = mongoose.model('Skill', SkillSchema);

module.exports = Skill;
