const SkillCategory = require('../models/SkillCategory');
const Skill = require('../models/Skill');
const cache = require('../utils/cache');
const { emit } = require('../utils/socket');

// @desc    Get all skill categories (with and without pagination)
// @route   GET /api/skill-categories
// @access  Public
const getSkillCategories = async (req, res) => {
  try {
    const cacheKey = `skillCategories:${req.originalUrl}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.status(200).json(cached);

    const page = parseInt(req.query.page);
    const limit = parseInt(req.query.limit);

    if (!page || !limit) {
      const categories = await SkillCategory.find();
      const resp = { success: true, count: categories.length, categories };
      cache.set(cacheKey, resp, 30);
      return res.status(200).json(resp);
    }

    const skip = (page - 1) * limit;
    const total = await SkillCategory.countDocuments();
    const categories = await SkillCategory.find().skip(skip).limit(limit);

    const resp = {
      success: true,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
      count: categories.length,
      categories,
    };
    cache.set(cacheKey, resp, 30);
    res.status(200).json(resp);
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single skill category
// @route   GET /api/skill-categories/:id
// @access  Public
const getSkillCategory = async (req, res) => {
  try {
    const cacheKey = `skillCategory:${req.params.id}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.status(200).json(cached);

    const category = await SkillCategory.findById(req.params.id);
    if (!category) return res.status(404).json({ success: false, message: 'Category not found' });

    const resp = { success: true, category };
    cache.set(cacheKey, resp, 60);
    res.status(200).json(resp);
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create a skill category
// @route   POST /api/skill-categories
// @access  Private
const createSkillCategory = async (req, res) => {
  try {
    const category = await SkillCategory.create(req.body);
    cache.flush();
    emit('refresh-data', { resource: 'skill-category', action: 'create', categoryId: category._id });
    res.status(201).json({ success: true, message: 'Category added successfully', category });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Create multiple skill categories
// @route   POST /api/skill-categories/bulk
// @access  Private
const createMultipleSkillCategories = async (req, res) => {
  try {
    const categories = req.body;

    if (!Array.isArray(categories) || categories.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a non-empty categories array',
      });
    }

    const validationResults = await Promise.all(
      categories.map(async (category, index) => {
        if (!category || typeof category !== 'object' || Array.isArray(category)) {
          return { index, message: 'Each category must be an object' };
        }

        try {
          await new SkillCategory(category).validate();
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
        message: 'One or more categories failed validation',
        errors: validationErrors,
      });
    }

    const existingCategories = await SkillCategory.find({
      name: { $in: categories.map((category) => category.name) },
    }).select('name');
    const existingNames = new Set(existingCategories.map((category) => category.name));
    const seenNames = new Set();
    const duplicateNames = [];

    categories.forEach((category, index) => {
      const name = String(category.name);
      if (existingNames.has(name) || seenNames.has(name)) {
        duplicateNames.push({ index, message: 'Category name already exists' });
      }
      seenNames.add(name);
    });

    if (duplicateNames.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'One or more category names already exist',
        errors: duplicateNames,
      });
    }

    const createdCategories = await SkillCategory.insertMany(categories, { ordered: true });

    cache.flush();
    emit('refresh-data', {
      resource: 'skill-category',
      action: 'createMany',
      insertedCount: createdCategories.length,
    });
    res.status(201).json({
      success: true,
      message: `${createdCategories.length} skill categories added successfully`,
      insertedCount: createdCategories.length,
      categories: createdCategories,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update a skill category
// @route   PUT /api/skill-categories/:id
// @access  Private
const updateSkillCategory = async (req, res) => {
  try {
    const category = await SkillCategory.findById(req.params.id);
    if (!category) return res.status(404).json({ success: false, message: 'Category not found' });

    const updatedCategory = await SkillCategory.findByIdAndUpdate(req.params.id, req.body, { new: true });
    cache.flush();
    emit('refresh-data', { resource: 'skill-category', action: 'update', categoryId: updatedCategory._id });
    res.status(200).json({ success: true, message: 'Category updated successfully', category: updatedCategory });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Delete a skill category
// @route   DELETE /api/skill-categories/:id
// @access  Private
const deleteSkillCategory = async (req, res) => {
  try {
    const category = await SkillCategory.findById(req.params.id);
    if (!category) return res.status(404).json({ success: false, message: 'Category not found' });

    // Check if any skills are referencing this category before deletion
    const skillsCount = await Skill.countDocuments({ category: req.params.id });
    if (skillsCount > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete category because it has associated skills. Please delete or reassign the skills first.',
      });
    }

    await category.deleteOne();
    cache.flush();
    emit('refresh-data', { resource: 'skill-category', action: 'delete', categoryId: category._id });
    res.status(200).json({ success: true, message: 'Category deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getSkillCategories,
  getSkillCategory,
  createSkillCategory,
  createMultipleSkillCategories,
  updateSkillCategory,
  deleteSkillCategory,
};