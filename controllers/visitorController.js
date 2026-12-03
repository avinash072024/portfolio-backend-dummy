const Visitor = require('../models/Visitor');
const cache = require('../utils/cache');
const { emit } = require('../utils/socket');

// @desc    Save visitor data
// @route   POST /api/visitor/log
// @access  Public
const saveVisitorData = async (req, res) => {
  try {
    const visitorData = req.body;
    const { ip } = visitorData;

    // Check if visitor with same IP already exists
    const existingVisitor = await Visitor.findOne({ ip });


    if (existingVisitor) {
      return res.status(200).json({
        success: true,
        message: 'Visitor already exists, no need to save again',
        // data: existingVisitor,
      });
    }

    const visitor = new Visitor(visitorData);
    await visitor.save();

    // clear caches so admin list reflects new visitor
    cache.flush();
    emit('refresh-data', { resource: 'visitor', action: 'create', visitorId: visitor._id });

    res.status(201).json({
      success: true,
      message: 'Visitor data logged successfully',
      // data: visitor,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error logging visitor data',
      error: error.message,
    });
  }
};

// @desc    Get all visitors
// @route   GET /api/visitor/all
// @access  Private (Admin only - adding simple protection later if needed)
// @query   page    {number}  Page number (optional, requires limit)
// @query   limit   {number}  Records per page (optional, requires page)
// @query   date    {string}  Filter by createdAt date in YYYY-MM-DD format (optional)
const getVisitors = async (req, res) => {
  try {
    const page = parseInt(req.query.page);
    const limit = parseInt(req.query.limit);
    const { date } = req.query;

    // Build date filter on createdAt if ?date=YYYY-MM-DD is provided
    const filter = {};
    if (date) {
      const startOfDay = new Date(date);
      if (isNaN(startOfDay.getTime())) {
        return res.status(400).json({
          success: false,
          message: 'Invalid date format. Please use YYYY-MM-DD.',
        });
      }
      const endOfDay = new Date(date);
      endOfDay.setUTCHours(23, 59, 59, 999);
      filter.createdAt = { $gte: startOfDay, $lte: endOfDay };
    }

    const cacheKey = `visitors:${req.originalUrl}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.status(200).json(cached);

    // If no pagination params → return all (with optional date filter)
    if (!page || !limit) {
      const Visitors = await Visitor.find(filter).sort({ createdAt: -1 });
      const resp = {
        success: true,
        count: Visitors.length,
        ...(date && { date }),
        Visitors,
      };
      cache.set(cacheKey, resp, 30);
      return res.status(200).json(resp);
    }

    // With pagination (and optional date filter)
    const skip = (page - 1) * limit;

    const total = await Visitor.countDocuments(filter);
    const Visitors = await Visitor.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit);

    const resp = {
      success: true,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      count: Visitors.length,
      ...(date && { date }),
      Visitors,
    };
    cache.set(cacheKey, resp, 30);
    res.status(200).json(resp);

  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get visitor record count only
// @route   GET /api/visitor/count
// @access  Private (Admin only)
// @query   date    {string}  Filter by createdAt date in YYYY-MM-DD format (optional)
const getVisitorCount = async (req, res) => {
  try {
    const { date } = req.query;

    // Build date filter on createdAt if ?date=YYYY-MM-DD is provided
    const filter = {};
    if (date) {
      const startOfDay = new Date(date);
      if (isNaN(startOfDay.getTime())) {
        return res.status(400).json({
          success: false,
          message: 'Invalid date format. Please use YYYY-MM-DD.',
        });
      }
      const endOfDay = new Date(date);
      endOfDay.setUTCHours(23, 59, 59, 999);
      filter.createdAt = { $gte: startOfDay, $lte: endOfDay };
    }

    const cacheKey = `visitors:count:${req.originalUrl}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.status(200).json(cached);

    const count = await Visitor.countDocuments(filter);

    const resp = {
      success: true,
      ...(date && { date }),
      count,
    };

    cache.set(cacheKey, resp, 30);
    res.status(200).json(resp);

  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete duplicate visitors based on IP (keeps the oldest record)
// @route   DELETE /api/visitor/duplicates
// @access  Private (Admin only)
const deleteDuplicateVisitors = async (req, res) => {
  try {
    // 1. Group by IP and find all duplicates
    const duplicates = await Visitor.aggregate([
      {
        $group: {
          _id: "$ip",
          uniqueIds: { $push: "$_id" }, // Collect all document IDs for this IP
          count: { $sum: 1 },           // Count occurrences
          firstSeen: { $min: "$createdAt" } // Optional: track earliest date
        }
      },
      {
        $match: {
          count: { $gt: 1 } // Only look at IPs that appear more than once
        }
      }
    ]);

    let totalDeleted = 0;
    const idsToDelete = [];

    // 2. Loop through duplicates and separate the first entry from the rest
    duplicates.forEach(doc => {
      // doc.uniqueIds contains all IDs for a single IP.
      // We skip the first ID (oldest) and collect the rest for deletion.
      const [...duplicatesToRemove] = doc.uniqueIds.slice(1);
      idsToDelete.push(...duplicatesToRemove);
    });

    // 3. Perform a bulk delete if duplicates exist
    if (idsToDelete.length > 0) {
      const result = await Visitor.deleteMany({ _id: { $in: idsToDelete } });
      totalDeleted = result.deletedCount;

      // Clear your cache so the admin dashboard reflects changes immediately
      cache.flush();
      emit('refresh-data', { resource: 'visitor', action: 'deleteMany', deletedCount: totalDeleted });
    }

    res.status(200).json({
      success: true,
      message: totalDeleted > 0
        ? `Successfully removed ${totalDeleted} duplicate visitor records.`
        : 'No duplicate records found.',
      deletedCount: totalDeleted
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error deleting duplicate visitors',
      error: error.message
    });
  }
};

// @desc    Save multiple visitor records
// @route   POST /api/visitor/bulk
// @access  Public
const saveMultipleVisitors = async (req, res) => {
  try {
    const visitorsData = req.body;

    // Validate request body
    if (!Array.isArray(visitorsData) || visitorsData.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide an array of visitor records.',
      });
    }

    // Remove invalid records
    const validVisitors = visitorsData.filter(
      (visitor) => visitor && visitor.ip
    );

    if (validVisitors.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No valid visitor records found. IP is required.',
      });
    }

    // Get unique IPs from request
    const uniqueVisitorsMap = new Map();

    validVisitors.forEach((visitor) => {
      if (!uniqueVisitorsMap.has(visitor.ip)) {
        uniqueVisitorsMap.set(visitor.ip, visitor);
      }
    });

    const uniqueVisitors = Array.from(uniqueVisitorsMap.values());

    const ips = uniqueVisitors.map((visitor) => visitor.ip);

    // Find visitors that already exist in database
    const existingVisitors = await Visitor.find(
      { ip: { $in: ips } },
      { ip: 1 }
    ).lean();

    const existingIPs = new Set(
      existingVisitors.map((visitor) => visitor.ip)
    );

    // Keep only new visitors
    const newVisitors = uniqueVisitors.filter(
      (visitor) => !existingIPs.has(visitor.ip)
    );

    // If all visitors already exist
    if (newVisitors.length === 0) {
      return res.status(200).json({
        success: true,
        message: 'All visitors already exist. No new records were added.',
        insertedCount: 0,
        skippedCount: uniqueVisitors.length,
      });
    }

    // Insert new visitors
    const insertedVisitors = await Visitor.insertMany(newVisitors);

    // Clear cache
    cache.flush();

    // Emit socket event
    emit('refresh-data', {
      resource: 'visitor',
      action: 'createMany',
      insertedCount: insertedVisitors.length,
    });

    return res.status(201).json({
      success: true,
      message: `${insertedVisitors.length} visitor records added successfully.`,
      insertedCount: insertedVisitors.length,
      skippedCount: uniqueVisitors.length - insertedVisitors.length,
      data: insertedVisitors,
    });

  } catch (error) {
    console.error('Error saving multiple visitors:', error);

    return res.status(500).json({
      success: false,
      message: 'Error saving multiple visitor records.',
      error: error.message,
    });
  }
};

// Don't forget to export it at the bottom of your file
module.exports = {
  saveVisitorData,
  getVisitors,
  getVisitorCount,
  deleteDuplicateVisitors, // <-- Added here
  saveMultipleVisitors
};
