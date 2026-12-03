const Service = require('../models/Service');
const cache = require('../utils/cache');
const { emit } = require('../utils/socket');


// @desc    Get all services
// @route   GET /api/services/all
// @access  Public
const getAllServices = async (req, res) => {
  try {
    const cacheKey = `services:${req.originalUrl}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.status(200).json(cached);

    const { search, page: pageQuery, limit: limitQuery } = req.query;
    const page = parseInt(pageQuery);
    const limit = parseInt(limitQuery);

    let query = {};
    if (search) {
      query = { title: { $regex: search, $options: 'i' } };
    }

    // If no pagination params → return all filtered
    if (!page || !limit) {
      const services = await Service.find(query);
      const resp = {
        success: true,
        count: services.length,
        services,
      };
      cache.set(cacheKey, resp, 30);
      return res.status(200).json(resp);
    }

    // With pagination  
    const skip = (page - 1) * limit;

    const total = await Service.countDocuments(query);
    const services = await Service.find(query).skip(skip).limit(limit);

    const resp = {
      success: true,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      count: services.length,
      services,
    };
    cache.set(cacheKey, resp, 30);
    res.status(200).json(resp);

  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get all true services
// @route   GET /api/services
// @access  Public
const getServices = async (req, res) => {
  try {
    const cacheKey = `services:${req.originalUrl}`;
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
      query.title = { $regex: search, $options: 'i' };
    }

    // If no pagination params → return all filtered
    if (!page || !limit) {
      const services = await Service.find(query);
      const resp = {
        success: true,
        count: services.length,
        services,
      };
      cache.set(cacheKey, resp, 30);
      return res.status(200).json(resp);
    }

    // With pagination  
    const skip = (page - 1) * limit;

    const total = await Service.countDocuments(query);
    const services = await Service.find(query).skip(skip).limit(limit);

    const resp = {
      success: true,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      count: services.length,
      services,
    };
    cache.set(cacheKey, resp, 30);
    res.status(200).json(resp);

  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single service
// @route   GET /api/services/:id
// @access  Public
const getServiceById = async (req, res) => {
  try {
    const cacheKey = `service:${req.params.id}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.status(200).json(cached);

    const service = await Service.findById(req.params.id);
    if (!service) {
      return res.status(404).json({ success: false, message: 'Service not found' });
    }
    const resp = { success: true, service };
    cache.set(cacheKey, resp, 60);
    res.status(200).json(resp);
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create a service
// @route   POST /api/services
// @access  Private
const createService = async (req, res) => {
  try {
    const service = await Service.create(req.body);
    cache.flush();
    emit('refresh-data', { resource: 'service', action: 'create', serviceId: service._id });
    res.status(201).json({ success: true, message: 'Service added successfully' });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Create multiple services
// @route   POST /api/services/bulk
// @access  Private
const createMultipleServices = async (req, res) => {
  try {
    const services = req.body;

    if (!Array.isArray(services) || services.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a non-empty services array',
      });
    }

    const validationResults = await Promise.all(
      services.map(async (service, index) => {
        if (!service || typeof service !== 'object' || Array.isArray(service)) {
          return { index, message: 'Each service must be an object' };
        }

        try {
          await new Service(service).validate();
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
        message: 'One or more services failed validation',
        errors: validationErrors,
      });
    }

    const createdServices = await Service.insertMany(services, { ordered: true });

    cache.flush();
    emit('refresh-data', {
      resource: 'service',
      action: 'createMany',
      insertedCount: createdServices.length,
    });
    res.status(201).json({
      success: true,
      message: `${createdServices.length} services created successfully`,
      insertedCount: createdServices.length,
      services: createdServices,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update a service
// @route   PUT /api/services/:id
// @access  Private
const updateService = async (req, res) => {
  try {
    const service = await Service.findById(req.params.id);

    if (!service) {
      return res.status(404).json({ success: false, message: 'Service not found' });
    }

    const updatedService = await Service.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );

    cache.flush();
    emit('refresh-data', { resource: 'service', action: 'update', serviceId: updatedService._id });
    res.status(200).json({ success: true, message: 'Service updated successfully' });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Delete a service
// @route   DELETE /api/services/:id
// @access  Private
const deleteService = async (req, res) => {
  try {
    const service = await Service.findById(req.params.id);

    if (!service) {
      return res.status(404).json({ success: false, message: 'Service not found' });
    }

    await service.deleteOne();

    cache.flush();
    emit('refresh-data', { resource: 'service', action: 'delete', serviceId: service._id });
    res.status(200).json({ success: true, message: 'Service deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete multiple services
// @route   DELETE /api/services/bulk
// @access  Private
const deleteMultipleServices = async (req, res) => {
  try {
    const { ids } = req.body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, message: 'Please provide an array of service IDs to delete' });
    }

    const result = await Service.deleteMany({ _id: { $in: ids } });

    if (result.deletedCount === 0) {
      return res.status(404).json({ success: false, message: 'No services found for the provided IDs' });
    }

    const deleteCount = `${result.deletedCount}` === '1' ? 'service' : 'services';

    cache.flush();
    emit('refresh-data', { resource: 'service', action: 'deleteMany', deletedCount: result.deletedCount });
    // res.status(200).json({
    //   success: true,
    //   message: `${result.deletedCount} service(s) deleted successfully`,
    //   deletedCount: result.deletedCount,
    // });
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
  getAllServices,
  getServices,
  getServiceById,
  createService,
  createMultipleServices,
  updateService,
  deleteService,
  deleteMultipleServices,
};
