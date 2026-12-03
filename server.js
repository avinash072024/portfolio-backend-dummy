const http = require('http');
const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const compression = require('compression');
const { Server } = require('socket.io');
const connectDB = require('./config/db');
const { setIo } = require('./utils/socket');
const projectRoutes = require('./routes/projectRoutes');
const projectCategoryRoutes = require('./routes/projectCategoryRoutes');
const skillRoutes = require('./routes/skillRoutes');
const skillCategoryRoutes = require('./routes/skillCategoryRoutes');
const adminRoutes = require('./routes/adminRoutes');
const contactRoutes = require('./routes/contactRoutes');
const serviceRoutes = require('./routes/serviceRoutes');
const visitorRoutes = require('./routes/visitorRoutes');
const experienceRoutes = require('./routes/experienceRoutes');
const educationRoutes = require('./routes/educationRoutes');
const feedbackRoutes = require('./routes/feedbackRoutes');
const emailRoutes = require('./routes/emailRoutes');
const resumeRoutes = require('./routes/resumeRoutes');
const positionRoutes = require('./routes/positionRoutes');
const path = require('path');


// Load env vars
dotenv.config();

// Connect to database
connectDB();

const app = express();
const server = http.createServer(app);

// Define allowed origins
const allowedOrigins = [
  process.env.CLIENT_URL1,
  process.env.CLIENT_URL2,
  process.env.CLIENT_URL3,
  process.env.CLIENT_URL4,
  process.env.CLIENT_URL5,
  process.env.CLIENT_URL6,
];

// Socket.IO setup
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  },
});
setIo(io);

io.on('connection', (socket) => {
  console.log('Socket connected:', socket.id);
  socket.on('disconnect', () => {
    console.log('Socket disconnected:', socket.id);
  });
});

// attach io to app so controllers can use it via req.app.get('io')
app.set('io', io);

// Middleware with restricted CORS origins
app.use(cors({
  origin: allowedOrigins,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  credentials: true
}));

app.use(compression());
app.use(
  [
    '/api/projects/bulk',
    '/api/skills/bulk',
    '/api/services/bulk',
    '/api/feedback/bulk',
    '/api/education/bulk',
    '/api/experience/bulk',
    '/api/visitor/bulk'
  ],
  express.json({ limit: '10mb' })
);
app.use(express.json());

// Serve uploaded files
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Routes
app.use('/api/projects', projectRoutes);
app.use('/api/project-categories', projectCategoryRoutes);
app.use('/api/skills', skillRoutes);
app.use('/api/skill-categories', skillCategoryRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/visitor', visitorRoutes);
app.use('/api/experience', experienceRoutes);
app.use('/api/education', educationRoutes);
app.use('/api/feedback', feedbackRoutes);
app.use('/api/email', emailRoutes);
app.use('/api/resumes', resumeRoutes);
app.use('/api/positions', positionRoutes);


// Base route for testing
app.get('/', (req, res) => {
  res.send({ success: true, message: 'Portfolio API is running...' });
});

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => console.log(`Server running on port: http://localhost:${PORT}`));
