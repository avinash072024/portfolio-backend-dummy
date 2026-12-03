const Experience = require('../models/Experience');
const cache = require('../utils/cache');
const { emit } = require('../utils/socket');

// @desc    Get all experiences
// @route   GET /api/experience/all
// @access  Public
const getAllExperiences = async (req, res) => {
  try {
    const cacheKey = `experiences:${req.originalUrl}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.status(200).json(cached);

    const experiences = await Experience.find();

    let totalMonths = 0;

    experiences.forEach(exp => {
      if (exp.duration && exp.duration.includes('-')) {
        const parts = exp.duration.split('-').map(p => p.trim());

        const startDate = parseDate(parts[0]);
        const endDate = parseDate(parts[1]);

        if (startDate && endDate) {
          // Calculate months between start and end date
          const yearDiff = endDate.getFullYear() - startDate.getFullYear();
          const monthDiff = endDate.getMonth() - startDate.getMonth();
          const durationMonths = (yearDiff * 12) + monthDiff;

          if (durationMonths > 0) {
            totalMonths += durationMonths;
          }
        }
      }
    });

    // Convert total months to years rounded to 1 decimal place
    const totalYears = Number((totalMonths / 12).toFixed(1));

    const resp = {
      success: true,
      count: experiences.length,
      totalExperience: totalYears, // e.g. 4.5
      experiences
    };

    cache.set(cacheKey, resp, 30);
    res.status(200).json(resp);

  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get active experiences
// @route   GET /api/experience
// @access  Public
const getExperiences = async (req, res) => {
  try {
    const cacheKey = `experiences:${req.originalUrl}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.status(200).json(cached);

    const { isActive: isActiveQuery } = req.query;
    if (isActiveQuery !== undefined && !['true', 'false'].includes(isActiveQuery)) {
      return res.status(400).json({ success: false, message: 'isActive must be true or false' });
    }

    const query = { isActive: isActiveQuery === undefined ? true : isActiveQuery === 'true' };
    const experiences = await Experience.find(query);

    let totalMonths = 0;

    experiences.forEach(exp => {
      if (exp.duration && exp.duration.includes('-')) {
        const parts = exp.duration.split('-').map(p => p.trim());

        const startDate = parseDate(parts[0]);
        const endDate = parseDate(parts[1]);

        if (startDate && endDate) {
          // Calculate months between start and end date
          const yearDiff = endDate.getFullYear() - startDate.getFullYear();
          const monthDiff = endDate.getMonth() - startDate.getMonth();
          const durationMonths = (yearDiff * 12) + monthDiff;

          if (durationMonths > 0) {
            totalMonths += durationMonths;
          }
        }
      }
    });

    // Convert total months to years rounded to 1 decimal place
    const totalYears = Number((totalMonths / 12).toFixed(1));

    const resp = {
      success: true,
      count: experiences.length,
      totalExperience: totalYears, // e.g. 4.5
      experiences
    };

    cache.set(cacheKey, resp, 30);
    res.status(200).json(resp);

  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Helper function to parse "Jan 2021", "Mar 2024", or "Present"
const parseDate = (dateStr) => {
  if (!dateStr) return null;
  const cleanStr = dateStr.trim();

  if (cleanStr.toLowerCase() === 'present') {
    return new Date();
  }

  const parsed = new Date(cleanStr);
  return isNaN(parsed.getTime()) ? null : parsed;
};

// @desc    Get single experience
// @route   GET /api/experience/:id
// @access  Public
const getExperienceById = async (req, res) => {
  try {
    const experience = await Experience.findById(req.params.id);
    if (!experience) {
      return res.status(404).json({ success: false, message: 'Experience not found' });
    }
    res.status(200).json({ success: true, experience });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create an experience
// @route   POST /api/experience
// @access  Private
const createExperience = async (req, res) => {
  try {
    const { title, company, duration, description, isActive } = req.body;

    if (!title || !company || !duration) {
      return res.status(400).json({ success: false, message: 'Please add all required fields' });
    }
    if (isActive !== undefined && typeof isActive !== 'boolean') {
      return res.status(400).json({ success: false, message: 'isActive must be a boolean' });
    }

    const experience = await Experience.create({
      title,
      company,
      duration,
      description,
      ...(isActive !== undefined && { isActive }),
    });

    cache.flush();
    emit('refresh-data', { resource: 'experience', action: 'create', experienceId: experience._id });
    res.status(201).json({ success: true, message: 'Experience created successfully', data: experience });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create multiple experience records
// @route   POST /api/experience/bulk
// @access  Private
const createMultipleExperiences = async (req, res) => {
  try {
    const experiences = req.body;

    if (!Array.isArray(experiences) || experiences.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a non-empty experiences array',
      });
    }

    const validationResults = await Promise.all(
      experiences.map(async (experience, index) => {
        if (!experience || typeof experience !== 'object' || Array.isArray(experience)) {
          return { index, message: 'Each experience must be an object' };
        }

        try {
          await new Experience(experience).validate();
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
        message: 'One or more experiences failed validation',
        errors: validationErrors,
      });
    }

    const createdExperiences = await Experience.insertMany(experiences, { ordered: true });

    cache.flush();
    emit('refresh-data', {
      resource: 'experience',
      action: 'createMany',
      insertedCount: createdExperiences.length,
    });
    res.status(201).json({
      success: true,
      message: `${createdExperiences.length} experiences created successfully`,
      insertedCount: createdExperiences.length,
      experiences: createdExperiences,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update an experience
// @route   PUT /api/experience/:id
// @access  Private
const updateExperience = async (req, res) => {
  try {
    const experience = await Experience.findById(req.params.id);

    if (!experience) {
      return res.status(404).json({ success: false, message: 'Experience not found' });
    }

    const updatedExperience = await Experience.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );

    cache.flush();
    emit('refresh-data', { resource: 'experience', action: 'update', experienceId: updatedExperience._id });
    res.status(200).json({ success: true, message: 'Experience updated successfully', data: updatedExperience });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Set the active status for one experience
// @route   PATCH /api/experience/:id/status
// @access  Private
const updateExperienceStatus = async (req, res) => {
  try {
    const { isActive } = req.body;
    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ success: false, message: 'isActive must be a boolean' });
    }

    const experience = await Experience.findByIdAndUpdate(
      req.params.id,
      { $set: { isActive } },
      { new: true, runValidators: true }
    );
    if (!experience) {
      return res.status(404).json({ success: false, message: 'Experience not found' });
    }

    cache.flush();
    emit('refresh-data', { resource: 'experience', action: 'updateStatus', experienceId: experience._id, isActive });
    res.status(200).json({
      success: true,
      message: `Experience ${isActive ? 'activated' : 'deactivated'} successfully`,
      experience,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Set the active status for multiple experiences
// @route   PATCH /api/experience/bulk/status
// @access  Private
const updateMultipleExperienceStatuses = async (req, res) => {
  try {
    const { ids, isActive } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, message: 'Please provide at least one experience id' });
    }
    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ success: false, message: 'isActive must be a boolean' });
    }

    const result = await Experience.updateMany(
      { _id: { $in: ids } },
      { $set: { isActive } }
    );
    cache.flush();
    emit('refresh-data', { resource: 'experience', action: 'updateStatusMany', modifiedCount: result.modifiedCount, isActive });
    res.status(200).json({
      success: true,
      message: `${result.modifiedCount} experience${result.modifiedCount === 1 ? '' : 's'} ${isActive ? 'activated' : 'deactivated'} successfully`,
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Delete an experience
// @route   DELETE /api/experience/:id
// @access  Private
const deleteExperience = async (req, res) => {
  try {
    const experience = await Experience.findById(req.params.id);

    if (!experience) {
      return res.status(404).json({ success: false, message: 'Experience not found' });
    }

    await experience.deleteOne();

    cache.flush();
    emit('refresh-data', { resource: 'experience', action: 'delete', experienceId: experience._id });
    res.status(200).json({ success: true, message: 'Experience deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete multiple experience records
// @route   DELETE /api/experience/bulk
// @access  Private
const deleteMultipleExperience = async (req, res) => {
  try {
    const { ids } = req.body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, message: 'Please provide an array of experience IDs to delete' });
    }

    const result = await Experience.deleteMany({ _id: { $in: ids } });

    if (result.deletedCount === 0) {
      return res.status(404).json({ success: false, message: 'No experience records found for the provided IDs' });
    }

    const deleteCount = `experience ${result.deletedCount}` === '1' ? 'record' : 'records';

    cache.flush();
    emit('refresh-data', { resource: 'experience', action: 'deleteMany', deletedCount: result.deletedCount });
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
  getAllExperiences,
  getExperiences,
  getExperienceById,
  createExperience,
  createMultipleExperiences,
  updateExperience,
  deleteExperience,
  updateExperienceStatus,
  updateMultipleExperienceStatuses,
  deleteMultipleExperience
};
