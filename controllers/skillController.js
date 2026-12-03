const Skill = require('../models/Skill');
const SkillCategory = require('../models/SkillCategory');
const mongoose = require('mongoose');
const cache = require('../utils/cache');
const { emit } = require('../utils/socket');

const populateSkillCategory = async (skills) => {
  if (skills == null) {
    return skills;
  }

  const getCategoryId = (category) => {
    if (category == null) {
      return null;
    }

    const id = typeof category === 'object' && category._id ? category._id : category;
    const categoryId = String(id);
    return mongoose.Types.ObjectId.isValid(categoryId) ? categoryId : null;
  };

  const skillList = Array.isArray(skills) ? skills : [skills];
  const categoryIds = [...new Set(
    skillList
      .map((skill) => getCategoryId(skill.category))
      .filter(Boolean)
  )];

  if (categoryIds.length === 0) {
    return skills;
  }

  const categories = await SkillCategory.find({ _id: { $in: categoryIds } }).lean();
  const categoriesById = new Map(categories.map((category) => [String(category._id), category]));

  const populatedSkills = skillList.map((skill) => {
    const skillData = typeof skill.toObject === 'function' ? skill.toObject() : { ...skill };
    const categoryId = getCategoryId(skill.category);

    return {
      ...skillData,
      category: categoriesById.get(categoryId) || skill.category,
    };
  });

  return Array.isArray(skills) ? populatedSkills : populatedSkills[0];
};

// @desc    Get all skills
// @route   GET /api/skills/all
// @access  Public
const getAllSkills = async (req, res) => {
  try {
    const cacheKey = `skills:${req.originalUrl}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.status(200).json(cached);

    const { search, page: pageQuery, limit: limitQuery } = req.query;
    const page = parseInt(pageQuery);
    const limit = parseInt(limitQuery);

    let query = {};
    if (search) {
      query = { name: { $regex: search, $options: 'i' } };
    }

    // If no pagination params → return all filtered
    if (!page || !limit) {
      const skills = await populateSkillCategory(await Skill.find(query));
      const resp = {
        success: true,
        count: skills.length,
        skills,
      };
      cache.set(cacheKey, resp, 30);
      return res.status(200).json(resp);
    }

    // With pagination
    const skip = (page - 1) * limit;
    const total = await Skill.countDocuments(query);
    const skills = await populateSkillCategory(await Skill.find(query)
      .skip(skip)
      .limit(limit));

    const resp = {
      success: true,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      count: skills.length,
      skills,
    };
    cache.set(cacheKey, resp, 30);
    res.status(200).json(resp);

  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get all true skills
// @route   GET /api/skills
// @access  Public
const getSkills = async (req, res) => {
  try {
    const cacheKey = `skills:${req.originalUrl}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.status(200).json(cached);

    const { search, page: pageQuery, limit: limitQuery, isActive: isActiveQuery } = req.query;
    const page = parseInt(pageQuery);
    const limit = parseInt(limitQuery);

    if (isActiveQuery !== undefined && !['true', 'false'].includes(isActiveQuery)) {
      return res.status(400).json({
        success: false,
        message: 'isActive must be true or false',
      });
    }

    const query = {
      isActive: isActiveQuery === undefined ? true : isActiveQuery === 'true',
    };
    if (search) {
      query.name = { $regex: search, $options: 'i' };
    }

    // If no pagination params → return all filtered
    if (!page || !limit) {
      const skills = await populateSkillCategory(await Skill.find(query));
      const resp = {
        success: true,
        count: skills.length,
        skills,
      };
      cache.set(cacheKey, resp, 30);
      return res.status(200).json(resp);
    }

    // With pagination
    const skip = (page - 1) * limit;
    const total = await Skill.countDocuments(query);
    const skills = await populateSkillCategory(await Skill.find(query)
      .skip(skip)
      .limit(limit));

    const resp = {
      success: true,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      count: skills.length,
      skills,
    };
    cache.set(cacheKey, resp, 30);
    res.status(200).json(resp);

  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single skill
// @route   GET /api/skills/:id
// @access  Public
const getSkill = async (req, res) => {
  try {
    const cacheKey = `skill:${req.params.id}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.status(200).json(cached);

    const skill = await populateSkillCategory(await Skill.findById(req.params.id));
    if (!skill) {
      return res.status(404).json({ success: false, message: 'Skill not found' });
    }
    const resp = { success: true, skill };
    cache.set(cacheKey, resp, 60);
    res.status(200).json(resp);
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create a skill
// @route   POST /api/skills
// @access  Private
const createSkill = async (req, res) => {
  try {
    // Validate if category exists
    if (req.body.category) {
      const categoryExists = await SkillCategory.findById(req.body.category);
      if (!categoryExists) {
        return res.status(400).json({ success: false, message: 'Invalid category ID provided' });
      }
    }

    const skill = await Skill.create(req.body);
    const populatedSkill = await populateSkillCategory(skill);

    cache.flush();
    emit('refresh-data', { resource: 'skill', action: 'create', skillId: skill._id });
    res.status(201).json({ success: true, message: 'Skill added successfully' });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Create multiple skills
// @route   POST /api/skills/bulk
// @access  Private
const createMultipleSkills = async (req, res) => {
  try {
    const skills = req.body;

    if (!Array.isArray(skills) || skills.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a non-empty skills array',
      });
    }

    const validationResults = await Promise.all(
      skills.map(async (skill, index) => {
        if (!skill || typeof skill !== 'object' || Array.isArray(skill)) {
          return { index, message: 'Each skill must be an object' };
        }

        try {
          if (skill.category) {
            const categoryExists = await SkillCategory.findById(skill.category);
            if (!categoryExists) {
              return { index, message: `Invalid category ID: ${skill.category}` };
            }
          }
          await new Skill(skill).validate();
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
        message: 'One or more skills failed validation',
        errors: validationErrors,
      });
    }
    const createdSkills = await Skill.insertMany(skills, { ordered: true });
    const populatedSkills = await populateSkillCategory(createdSkills);

    cache.flush();
    emit('refresh-data', {
      resource: 'skill',
      action: 'createMany',
      insertedCount: createdSkills.length,
    });
    res.status(201).json({
      success: true,
      message: `${createdSkills.length} skills added successfully`,
      insertedCount: createdSkills.length,
      skills: populatedSkills,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update a skill
// @route   PUT /api/skills/:id
// @access  Private
const updateSkill = async (req, res) => {
  try {
    const skill = await Skill.findById(req.params.id);

    if (!skill) {
      return res.status(404).json({ success: false, message: 'Skill not found' });
    }

    if (req.body.category) {
      const categoryExists = await SkillCategory.findById(req.body.category);
      if (!categoryExists) {
        return res.status(400).json({ success: false, message: 'Invalid category ID provided' });
      }
    }

    const updatedSkill = await Skill.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );
    const populatedSkill = await populateSkillCategory(updatedSkill);

    cache.flush();
    emit('refresh-data', { resource: 'skill', action: 'update', skillId: populatedSkill._id });
    res.status(200).json({ success: true, message: 'Skill updated successfully', skill: populatedSkill });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Delete a skill
// @route   DELETE /api/skills/:id
// @access  Private
const deleteSkill = async (req, res) => {
  try {
    const skill = await Skill.findById(req.params.id);

    if (!skill) {
      return res.status(404).json({ success: false, message: 'Skill not found' });
    }

    await skill.deleteOne();
    cache.flush();
    emit('refresh-data', { resource: 'skill', action: 'delete', skillId: skill._id });
    res.status(200).json({ success: true, message: 'Skill deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete multiple skills
// @route   DELETE /api/skills/bulk
// @access  Private
const deleteMultipleSkills = async (req, res) => {
  try {
    const { ids } = req.body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, message: 'Please provide an array of skill IDs to delete' });
    }

    const result = await Skill.deleteMany({ _id: { $in: ids } });

    if (result.deletedCount === 0) {
      return res.status(404).json({ success: false, message: 'No skills found for the provided IDs' });
    }

    const deleteCount = `${result.deletedCount}` === '1' ? 'skill' : 'skills';

    cache.flush();
    emit('refresh-data', { resource: 'skill', action: 'deleteMany', deletedCount: result.deletedCount });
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
  getAllSkills,
  getSkills,
  getSkill,
  createSkill,
  createMultipleSkills,
  updateSkill,
  deleteSkill,
  deleteMultipleSkills,
};