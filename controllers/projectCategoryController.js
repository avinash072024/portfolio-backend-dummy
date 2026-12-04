const ProjectCategory = require('../models/ProjectCategory');
const cache = require('../utils/cache');
const { emit } = require('../utils/socket');

// @desc    Get all categories (with and without pagination)
// @route   GET /api/project-categories
// @access  Public
const getCategories = async (req, res) => {
  try {
    const cacheKey = `projectCategories:${req.originalUrl}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.status(200).json(cached);

    const page = parseInt(req.query.page);
    const limit = parseInt(req.query.limit);

    if (!page || !limit) {
      const categories = await ProjectCategory.find();
      const resp = { success: true, count: categories.length, categories };
      cache.set(cacheKey, resp, 30);
      return res.status(200).json(resp);
    }

    const skip = (page - 1) * limit;
    const total = await ProjectCategory.countDocuments();
    const categories = await ProjectCategory.find().skip(skip).limit(limit);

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

// @desc    Get single category
// @route   GET /api/project-categories/:id
// @access  Public
const getCategory = async (req, res) => {
  try {
    const cacheKey = `projectCategory:${req.params.id}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.status(200).json(cached);

    const category = await ProjectCategory.findById(req.params.id);
    if (!category) return res.status(404).json({ success: false, message: 'Category not found' });

    const resp = { success: true, category };
    cache.set(cacheKey, resp, 60);
    res.status(200).json(resp);
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create a category
// @route   POST /api/project-categories
// @access  Private
const createCategory = async (req, res) => {
  try {
    const category = await ProjectCategory.create(req.body);
    cache.flush();
    emit('refresh-data', { resource: 'project-category', action: 'create', categoryId: category._id });
    res.status(201).json({ success: true, message: 'Category added successfully' });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Create multiple project categories
// @route   POST /api/project-categories/bulk
// @access  Private
const createMultipleCategories = async (req, res) => {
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
          await new ProjectCategory(category).validate();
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

    const existingCategories = await ProjectCategory.find({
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

    const createdCategories = await ProjectCategory.insertMany(categories, { ordered: true });

    cache.flush();
    emit('refresh-data', {
      resource: 'project-category',
      action: 'createMany',
      insertedCount: createdCategories.length,
    });
    res.status(201).json({
      success: true,
      message: `${createdCategories.length} project categories added successfully`,
      insertedCount: createdCategories.length,
      categories: createdCategories,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update a category
// @route   PUT /api/project-categories/:id
// @access  Private
const updateCategory = async (req, res) => {
  try {
    const category = await ProjectCategory.findById(req.params.id);
    if (!category) return res.status(404).json({ success: false, message: 'Category not found' });

    const updatedCategory = await ProjectCategory.findByIdAndUpdate(req.params.id, req.body, { new: true });
    cache.flush();
    emit('refresh-data', { resource: 'project-category', action: 'update', categoryId: updatedCategory._id });
    res.status(200).json({ success: true, message: 'Category updated successfully' });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Delete a category
// @route   DELETE /api/project-categories/:id
// @access  Private
const deleteCategory = async (req, res) => {
  try {
    const category = await ProjectCategory.findById(req.params.id);
    if (!category) return res.status(404).json({ success: false, message: 'Category not found' });

    await category.deleteOne();
    cache.flush();
    emit('refresh-data', { resource: 'project-category', action: 'delete', categoryId: category._id });
    res.status(200).json({ success: true, message: 'Category deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getCategories,
  getCategory,
  createCategory,
  createMultipleCategories,
  updateCategory,
  deleteCategory,
};
