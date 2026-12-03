const Position = require('../models/Position');
const { emit } = require('../utils/socket');

// @desc    Get all positions
// @route   GET /api/positions
// @access  Public
const getPositions = async (req, res) => {
  try {
    const positions = await Position.find().sort({ createdAt: -1 });
    res.status(200).json({ success: true, count: positions.length, positions });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get the active position
// @route   GET /api/positions/active
// @access  Public
const getActivePosition = async (req, res) => {
  try {
    const position = await Position.findOne({ isActive: true }).sort({ updatedAt: -1 });
    res.status(200).json({ success: true, position });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create a position
// @route   POST /api/positions
// @access  Private
const createPosition = async (req, res) => {
  try {
    const { actualPosition, technicalPosition, isActive } = req.body;

    if (typeof actualPosition !== 'string' || !actualPosition.trim()) {
      return res.status(400).json({ success: false, message: 'actualPosition is required' });
    }
    if (typeof technicalPosition !== 'string' || !technicalPosition.trim()) {
      return res.status(400).json({ success: false, message: 'technicalPosition is required' });
    }
    if (isActive !== undefined && typeof isActive !== 'boolean') {
      return res.status(400).json({ success: false, message: 'isActive must be a boolean' });
    }

    const hasPositions = await Position.exists();
    const shouldBeActive = isActive === undefined ? !hasPositions : isActive;
    const position = await Position.create({
      actualPosition,
      technicalPosition,
      isActive: shouldBeActive,
    });

    if (shouldBeActive) {
      await Position.updateMany(
        { _id: { $ne: position._id } },
        { $set: { isActive: false } }
      );
    }

    emit('refresh-data', { resource: 'position', action: 'create', positionId: position._id });
    res.status(201).json({ success: true, message: 'Position created successfully', position });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Update a position
// @route   PUT /api/positions/:id
// @access  Private
const updatePosition = async (req, res) => {
  try {
    const position = await Position.findById(req.params.id);
    if (!position) {
      return res.status(404).json({ success: false, message: 'Position not found' });
    }

    const updates = {};
    for (const field of ['actualPosition', 'technicalPosition']) {
      if (req.body[field] !== undefined) {
        if (typeof req.body[field] !== 'string' || !req.body[field].trim()) {
          return res.status(400).json({ success: false, message: `${field} must be a non-empty string` });
        }
        updates[field] = req.body[field];
      }
    }
    if (req.body.isActive !== undefined) {
      if (typeof req.body.isActive !== 'boolean') {
        return res.status(400).json({ success: false, message: 'isActive must be a boolean' });
      }
      updates.isActive = req.body.isActive;
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ success: false, message: 'Please provide at least one field to update' });
    }

    const updatedPosition = await Position.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (updatedPosition.isActive) {
      await Position.updateMany(
        { _id: { $ne: updatedPosition._id } },
        { $set: { isActive: false } }
      );
    }

    emit('refresh-data', { resource: 'position', action: 'update', positionId: updatedPosition._id });
    res.status(200).json({ success: true, message: 'Position updated successfully', position: updatedPosition });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Delete a position
// @route   DELETE /api/positions/:id
// @access  Private
const deletePosition = async (req, res) => {
  try {
    const position = await Position.findById(req.params.id);
    if (!position) {
      return res.status(404).json({ success: false, message: 'Position not found' });
    }

    await position.deleteOne();
    emit('refresh-data', { resource: 'position', action: 'delete', positionId: position._id });
    res.status(200).json({ success: true, message: 'Position deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getPositions,
  getActivePosition,
  createPosition,
  updatePosition,
  deletePosition,
};
