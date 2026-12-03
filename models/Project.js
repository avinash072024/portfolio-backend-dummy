const mongoose = require('mongoose');

const projectSchema = mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Please add a title'],
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      required: [true, 'Please add a category'],
      ref: 'ProjectCategory', // This acts as the foreign key reference
    },
    clientName: {
      type: String
    },
    teamSize: {
      type: Number,
      required: [true, 'Please add a team size'],
    },
    completedYear: {
      type: String,
      required: [true, 'Please add a completed year'],
    },
    desc: {
      type: [String],
      required: [true, 'Please add a description'],
    },
    image: {
      type: String,
    },
    tools: {
      type: [String],
      required: [true, 'Please add a tools'],
    },
    link: {
      type: String,
    },
    showLink: {
      type: Boolean,
      default: false
    },
    showOnResume: {
      type: Boolean,
      default: false
    },
    isActive: {
      type: Boolean,
      default: true
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Project', projectSchema);
