const mongoose = require('mongoose');

const positionSchema = new mongoose.Schema(
  {
    actualPosition: {
      type: String,
      required: [true, 'Please add an actual position'],
      trim: true,
    },
    technicalPosition: {
      type: String,
      required: [true, 'Please add a technical position'],
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Position', positionSchema);
