const Project = require('../models/Project');
const ProjectCategory = require('../models/ProjectCategory');
const cache = require('../utils/cache');
const { emit } = require('../utils/socket');

const populateCategories = async (projects) => {
  const projectList = Array.isArray(projects) ? projects : [projects];
  const categoryIds = [
    ...new Set(
      projectList
        .map((project) => project.category?._id || project.category)
        .filter(Boolean)
        .map(String)
    ),
  ];
  const categories = categoryIds.length
    ? await ProjectCategory.find({ _id: { $in: categoryIds } }).lean()
    : [];
  const categoriesById = new Map(categories.map((category) => [String(category._id), category]));
  const populatedProjects = projectList.map((project) => {
    const projectData = project.toObject ? project.toObject() : project;
    const categoryId = projectData.category?._id || projectData.category;
    return {
      ...projectData,
      category: categoryId ? categoriesById.get(String(categoryId)) || null : null,
    };
  });

  return Array.isArray(projects) ? populatedProjects : populatedProjects[0];
};

// @desc    Get all projects
// @route   GET /api/projects/all
// @access  Public
const getAllProjects = async (req, res) => {
  try {
    const cacheKey = `projects2:${req.originalUrl}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.status(200).json(cached);

    const { search, showOnResume, page: pageQuery, limit: limitQuery } = req.query;
    const page = parseInt(pageQuery);
    const limit = parseInt(limitQuery);

    let query = {};
    
    // Search filter by title
    if (search) {
      query.title = { $regex: search, $options: 'i' };
    }

    // Filter by showOnResume if explicitly provided in query params
    if (showOnResume !== undefined) {
      query.showOnResume = showOnResume === 'true';
    }

    // If no pagination params → return all filtered
    if (!page || !limit) {
      const projects = await populateCategories(await Project.find(query).exec());
      const resp = {
        success: true,
        count: projects.length,
        projects,
      };
      cache.set(cacheKey, resp, 30);
      return res.status(200).json(resp);
    }

    // With pagination
    const skip = (page - 1) * limit;
    const total = await Project.countDocuments(query);
    const projects = await populateCategories(await Project.find(query)
      .skip(skip)
      .limit(limit)
      .exec());

    const resp = {
      success: true,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
      count: projects.length,
      projects,
    };
    cache.set(cacheKey, resp, 30);
    res.status(200).json(resp);

  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get all true projects
// @route   GET /api/projects
// @access  Public
const getProjects = async (req, res) => {
  try {
    const cacheKey = `projects2:${req.originalUrl}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.status(200).json(cached);

    const { search, showOnResume, isActive: isActiveQuery, page: pageQuery, limit: limitQuery } = req.query;
    const page = parseInt(pageQuery);
    const limit = parseInt(limitQuery);

    let query = { isActive: true };

    if (isActiveQuery !== undefined) {
      if (isActiveQuery !== 'true' && isActiveQuery !== 'false') {
        return res.status(400).json({ success: false, message: 'isActive must be true or false' });
      }
      query.isActive = isActiveQuery === 'true';
    }
    
    // Search filter by title
    if (search) {
      query.title = { $regex: search, $options: 'i' };
    }

    // Filter by showOnResume if explicitly provided in query params
    if (showOnResume !== undefined) {
      query.showOnResume = showOnResume === 'true';
    }

    // If no pagination params → return all filtered
    if (!page || !limit) {
      const projects = await populateCategories(await Project.find(query).exec());
      const resp = {
        success: true,
        count: projects.length,
        projects,
      };
      cache.set(cacheKey, resp, 30);
      return res.status(200).json(resp);
    }

    // With pagination
    const skip = (page - 1) * limit;
    const total = await Project.countDocuments(query);
    const projects = await populateCategories(await Project.find(query)
      .skip(skip)
      .limit(limit)
      .exec());

    const resp = {
      success: true,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
      count: projects.length,
      projects,
    };
    cache.set(cacheKey, resp, 30);
    res.status(200).json(resp);

  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single project
// @route   GET /api/projects/:id
// @access  Public
const getProject = async (req, res) => {
  try {
    const cacheKey = `projects2:${req.params.id}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.status(200).json(cached);

    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, message: 'Project not found' });
    }
    const resp = { success: true, project: await populateCategories(project) };
    cache.set(cacheKey, resp, 60);
    res.status(200).json(resp);
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create a project
// @route   POST /api/projects
// @access  Private (assume public for now)
const createProject = async (req, res) => {
  try {
    // Validate if category exists if provided
    if (req.body.category) {
      const categoryExists = await ProjectCategory.findById(req.body.category);
      if (!categoryExists) {
        return res.status(400).json({ success: false, message: 'Invalid category ID provided' });
      }
    }

    if (req.body.title !== undefined) {
      const existingProject = await Project.findOne({ title: req.body.title });
      if (existingProject) {
        return res.status(400).json({ success: false, message: 'Project title already exists' });
      }
    }
    const project = await Project.create(req.body);
    
    cache.flush();
    emit('refresh-data', { resource: 'project', action: 'create', projectId: project._id });
    res.status(201).json({ success: true, message: "Project added successfully" });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Create multiple projects
// @route   POST /api/projects/bulk
// @access  Private (assume public for now)
const createMultipleProjects = async (req, res) => {
  try {
    const projects = req.body;

    if (!Array.isArray(projects) || projects.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a non-empty projects array',
      });
    }

    // Validate categories for bulk entries
    for (const project of projects) {
      if (project.category) {
        const categoryExists = await ProjectCategory.findById(project.category);
        if (!categoryExists) {
          return res.status(400).json({ success: false, message: `Invalid category ID: ${project.category}` });
        }
      }
    }

    const validationResults = await Promise.all(
      projects.map(async (project, index) => {
        if (!project || typeof project !== 'object' || Array.isArray(project)) {
          return { index, message: 'Each project must be an object' };
        }

        try {
          await new Project(project).validate();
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
        message: 'One or more projects failed validation',
        errors: validationErrors,
      });
    }

    const existingProjects = await Project.find({
      title: { $in: projects.map((project) => project.title) },
    }).select('title');
    const existingTitles = new Set(existingProjects.map((project) => project.title));
    const seenTitles = new Set();
    const duplicateTitles = [];

    projects.forEach((project, index) => {
      const title = String(project.title);
      if (existingTitles.has(title) || seenTitles.has(title)) {
        duplicateTitles.push({ index, message: 'Project title already exists' });
      }
      seenTitles.add(title);
    });

    if (duplicateTitles.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'One or more project titles already exist',
        errors: duplicateTitles,
      });
    }

    const createdProjects = await Project.insertMany(projects, { ordered: true });

    cache.flush();
    emit('refresh-data', {
      resource: 'project',
      action: 'createMany',
      insertedCount: createdProjects.length,
    });
    res.status(201).json({
      success: true,
      message: `${createdProjects.length} projects added successfully`,
      insertedCount: createdProjects.length,
      projects: createdProjects,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update a project
// @route   PUT /api/projects/:id
// @access  Private
const updateProject = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({ success: false, message: 'Project not found' });
    }

    if (req.body.category) {
      const categoryExists = await ProjectCategory.findById(req.body.category);
      if (!categoryExists) {
        return res.status(400).json({ success: false, message: 'Invalid category ID provided' });
      }
    }

    if (req.body.title !== undefined) {
      const existingProject = await Project.findOne({
        title: req.body.title,
        _id: { $ne: project._id },
      });
      if (existingProject) {
        return res.status(400).json({ success: false, message: 'Project title already exists' });
      }
    }

    const updatedProject = await Project.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );

    if (!updatedProject) {
      return res.status(404).json({ success: false, message: 'Project not found' });
    }

    const projectWithCategory = await populateCategories(updatedProject);

    cache.flush();
    emit('refresh-data', { resource: 'project', action: 'update', projectId: projectWithCategory._id });
    res.status(200).json({ success: true, message: "Project updated successfully", project: projectWithCategory });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Delete a project
// @route   DELETE /api/projects/:id
// @access  Private
const deleteProject = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({ success: false, message: 'Project not found' });
    }

    await project.deleteOne();
    cache.flush();
    emit('refresh-data', { resource: 'project', action: 'delete', projectId: project._id });
    res.status(200).json({ success: true, message: 'Project deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete multiple projects
// @route   DELETE /api/projects/bulk
// @access  Private
const deleteMultipleProjects = async (req, res) => {
  try {
    const { ids } = req.body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, message: 'Please provide an array of project IDs to delete' });
    }

    const result = await Project.deleteMany({ _id: { $in: ids } });

    if (result.deletedCount === 0) {
      return res.status(404).json({ success: false, message: 'No projects found for the provided IDs' });
    }

    const deleteCount = `${result.deletedCount}` === '1' ? 'project' : 'projects';

    cache.flush();
    emit('refresh-data', { resource: 'project', action: 'deleteMany', deletedCount: result.deletedCount });
    res.status(200).json({
      success: true,
      message: `${result.deletedCount} ${deleteCount} deleted successfully`,
      deletedCount: result.deletedCount,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Set the active status for one project
// @route   PATCH /api/projects/:id/status
// @access  Private
const updateProjectStatus = async (req, res) => {
  try {
    const { isActive } = req.body;

    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ success: false, message: 'isActive must be a boolean' });
    }

    const project = await Project.findByIdAndUpdate(
      req.params.id,
      { $set: { isActive } },
      { new: true, runValidators: true }
    );

    if (!project) {
      return res.status(404).json({ success: false, message: 'Project not found' });
    }

    const projectWithCategory = await populateCategories(project);
    cache.flush();
    emit('refresh-data', { resource: 'project', action: 'updateStatus', projectId: projectWithCategory._id, isActive });
    res.status(200).json({ success: true, message: `Project ${projectWithCategory.isActive ? 'activated' : 'deactivated'} successfully`, project: projectWithCategory });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Set the visibility status for one project
// @route   PATCH /api/projects/:id/visibility
// @access  Private
const updateProjectVisibility = async (req, res) => {
  try {
    const { showOnResume } = req.body;

    if (typeof showOnResume !== 'boolean') {
      return res.status(400).json({ success: false, message: 'showOnResume must be a boolean' });
    }

    const project = await Project.findByIdAndUpdate(
      req.params.id,
      { $set: { showOnResume } },
      { new: true, runValidators: true }
    );

    if (!project) {
      return res.status(404).json({ success: false, message: 'Project not found' });
    }

    const projectWithCategory = await populateCategories(project);
    cache.flush();
    emit('refresh-data', { resource: 'project', action: 'updateVisibility', projectId: projectWithCategory._id, showOnResume });
    res.status(200).json({ success: true, message: `Project status updated to ${projectWithCategory.showOnResume ? 'visible' : 'hidden'} on resume`, project: projectWithCategory });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

module.exports = {
  getAllProjects,
  getProjects,
  getProject,
  createProject,
  createMultipleProjects,
  updateProject,
  deleteProject,
  deleteMultipleProjects,
  updateProjectStatus,
  updateProjectVisibility
};