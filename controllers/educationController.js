const Education = require('../models/Education');
const cache = require('../utils/cache');
const { emit } = require('../utils/socket');

// @desc    Get all education records
// @route   GET /api/education/all
// @access  Public
const getAllEducations = async (req, res) => {
  try {
    const cacheKey = `educations:${req.originalUrl}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.status(200).json(cached);

    const educations = await Education.find();
    const resp = {
      success: true,
      count: educations.length,
      educations,
    };
    cache.set(cacheKey, resp, 30);
    res.status(200).json(resp);
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get active education records
// @route   GET /api/education
// @access  Public
const getEducations = async (req, res) => {
  try {
    const cacheKey = `educations:${req.originalUrl}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.status(200).json(cached);

    const { isActive: isActiveQuery } = req.query;
    if (isActiveQuery !== undefined && !['true', 'false'].includes(isActiveQuery)) {
      return res.status(400).json({ success: false, message: 'isActive must be true or false' });
    }

    const query = { isActive: isActiveQuery === undefined ? true : isActiveQuery === 'true' };
    const educations = await Education.find(query);
    const resp = { success: true, count: educations.length, educations };
    cache.set(cacheKey, resp, 30);
    res.status(200).json(resp);
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single education record
// @route   GET /api/education/:id
// @access  Public
const getEducationById = async (req, res) => {
  try {
    const education = await Education.findById(req.params.id);
    if (!education) {
      return res.status(404).json({ success: false, message: 'Education not found' });
    }
    res.status(200).json({ success: true, education });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create an education record
// @route   POST /api/education
// @access  Private
const createEducation = async (req, res) => {
  try {
    const { title, institution, duration, description, isActive } = req.body;

    if (!title || !institution || !duration) {
      return res.status(400).json({ success: false, message: 'Please add all required fields' });
    }
    if (isActive !== undefined && typeof isActive !== 'boolean') {
      return res.status(400).json({ success: false, message: 'isActive must be a boolean' });
    }

    const education = await Education.create({
      title,
      institution,
      duration,
      description,
      ...(isActive !== undefined && { isActive }),
    });

    cache.flush();
    emit('refresh-data', { resource: 'education', action: 'create', educationId: education._id });
    res.status(201).json({ success: true, message: 'Education created successfully', data: education });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create multiple education records
// @route   POST /api/education/bulk
// @access  Private
const createMultipleEducations = async (req, res) => {
  try {
    const educations = req.body;

    if (!Array.isArray(educations) || educations.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a non-empty educations array',
      });
    }

    const validationResults = await Promise.all(
      educations.map(async (education, index) => {
        if (!education || typeof education !== 'object' || Array.isArray(education)) {
          return { index, message: 'Each education must be an object' };
        }

        try {
          await new Education(education).validate();
          return null;
        } catch (error) {
          return { index, message: error.message };
        }
      })
    );
    const validationErrors = validationResults.filter(Boolean);

    if (validationErrors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'One or more educations failed validation',
        errors: validationErrors,
      });
    }

    const createdEducations = await Education.insertMany(educations, { ordered: true });

    cache.flush();
    emit('refresh-data', {
      resource: 'education',
      action: 'createMany',
      insertedCount: createdEducations.length,
    });
    res.status(201).json({
      success: true,
      message: `${createdEducations.length} education records created successfully`,
      insertedCount: createdEducations.length,
      educations: createdEducations,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update an education record
// @route   PUT /api/education/:id
// @access  Private
const updateEducation = async (req, res) => {
  try {
    const education = await Education.findById(req.params.id);

    if (!education) {
      return res.status(404).json({ success: false, message: 'Education not found' });
    }

    const updatedEducation = await Education.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );

    cache.flush();
    emit('refresh-data', { resource: 'education', action: 'update', educationId: updatedEducation._id });
    res.status(200).json({ success: true, message: 'Education updated successfully', data: updatedEducation });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Set the active status for one education record
// @route   PATCH /api/education/:id/status
// @access  Private
const updateEducationStatus = async (req, res) => {
  try {
    const { isActive } = req.body;
    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ success: false, message: 'isActive must be a boolean' });
    }

    const education = await Education.findByIdAndUpdate(
      req.params.id,
      { $set: { isActive } },
      { new: true, runValidators: true }
    );
    if (!education) {
      return res.status(404).json({ success: false, message: 'Education not found' });
    }

    cache.flush();
    emit('refresh-data', { resource: 'education', action: 'updateStatus', educationId: education._id, isActive });
    res.status(200).json({
      success: true,
      message: `Education ${isActive ? 'activated' : 'deactivated'} successfully`,
      education,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Set the active status for multiple education records
// @route   PATCH /api/education/bulk/status
// @access  Private
const updateMultipleEducationStatuses = async (req, res) => {
  try {
    const { ids, isActive } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, message: 'Please provide at least one education id' });
    }
    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ success: false, message: 'isActive must be a boolean' });
    }

    const result = await Education.updateMany(
      { _id: { $in: ids } },
      { $set: { isActive } }
    );
    cache.flush();
    emit('refresh-data', { resource: 'education', action: 'updateStatusMany', modifiedCount: result.modifiedCount, isActive });
    res.status(200).json({
      success: true,
      message: `${result.modifiedCount} education record${result.modifiedCount === 1 ? '' : 's'} ${isActive ? 'activated' : 'deactivated'} successfully`,
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Delete an education record
// @route   DELETE /api/education/:id
// @access  Private
const deleteEducation = async (req, res) => {
  try {
    const education = await Education.findById(req.params.id);

    if (!education) {
      return res.status(404).json({ success: false, message: 'Education not found' });
    }

    await education.deleteOne();

    cache.flush();
    emit('refresh-data', { resource: 'education', action: 'delete', educationId: education._id });
    res.status(200).json({ success: true, message: 'Education deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete multiple education records
// @route   DELETE /api/education/bulk
// @access  Private
const deleteMultipleEducations = async (req, res) => {
  try {
    const { ids } = req.body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, message: 'Please provide an array of education IDs to delete' });
    }

    const result = await Education.deleteMany({ _id: { $in: ids } });

    if (result.deletedCount === 0) {
      return res.status(404).json({ success: false, message: 'No education records found for the provided IDs' });
    }

    const deleteCount = `education ${result.deletedCount}` === '1' ? 'record' : 'records';

    cache.flush();
    emit('refresh-data', { resource: 'education', action: 'deleteMany', deletedCount: result.deletedCount });
    res.status(200).json({
      success: true,
      message: `${result.deletedCount} ${deleteCount} deleted successfully`,
      deletedCount: result.deletedCount,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getAllEducations,
  getEducations,
  getEducationById,
  createEducation,
  createMultipleEducations,
  updateEducation,
  deleteEducation,
  updateEducationStatus,
  updateMultipleEducationStatuses,
  deleteMultipleEducations
};
