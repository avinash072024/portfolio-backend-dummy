const Contact = require('../models/Contact');
const Experience = require('../models/Experience');
const Skill = require('../models/Skill');
const SkillCategory = require('../models/SkillCategory');
const Project = require('../models/Project');
const ProjectCategory = require('../models/ProjectCategory');
const Education = require('../models/Education');
const Service = require('../models/Service');
const Position = require('../models/Position');
const PDFDocument = require('pdfkit');
const path = require('path');
const fs = require('fs');

const CALIBRI_FONT_FILES = {
  regular: 'calibri-regular.ttf',
  bold: 'calibri-bold.ttf',
  italic: 'calibri-italic.ttf',
  boldItalic: 'calibri-bold-italic.ttf',
};

const CALIBRI_FONT_DIRS = [
  path.join(__dirname, '../assets/fonts'),
  path.join(process.cwd(), 'assets', 'fonts'),
  path.join(process.cwd(), 'src', 'assets', 'fonts'),
];

const resolveFontPath = (fontDir, filename) => {
  const exactPath = path.join(fontDir, filename);
  if (fs.existsSync(exactPath)) {
    return exactPath;
  }

  const matchedFile = fs.readdirSync(fontDir).find((file) => file.toLowerCase() === filename.toLowerCase());

  return matchedFile ? path.join(fontDir, matchedFile) : null;
};

const registerCalibriFonts = (doc) => {
  const fontDir = CALIBRI_FONT_DIRS.find((dir) => fs.existsSync(dir));

  if (!fontDir) {
    console.warn('Calibri font directory not found. Falling back to Helvetica.');
    return false;
  }

  const regularPath = resolveFontPath(fontDir, CALIBRI_FONT_FILES.regular);
  const boldPath = resolveFontPath(fontDir, CALIBRI_FONT_FILES.bold);
  const italicPath = resolveFontPath(fontDir, CALIBRI_FONT_FILES.italic);
  const boldItalicPath = resolveFontPath(fontDir, CALIBRI_FONT_FILES.boldItalic);

  if (!regularPath || !boldPath) {
    console.warn('Required Calibri font files not found in:', fontDir);
    return false;
  }

  doc.registerFont('Calibri', regularPath);
  doc.registerFont('Calibri-Bold', boldPath);
  doc.registerFont('Calibri-Italic', italicPath || regularPath);
  doc.registerFont('Calibri-BoldItalic', boldItalicPath || boldPath);

  console.log('Calibri fonts loaded from:', fontDir);
  return true;
};

const drawSectionHeader = (doc, title, margin, contentWidth) => {
  if (doc.y > doc.page.height - 70) {
    doc.addPage();
  }

  doc.moveDown(0.25);

  doc.font('Calibri-Bold')
    .fontSize(10.5)
    .fillColor('#000000')
    .text(title.toUpperCase(), margin, doc.y);

  doc.moveDown(0.12);

  const lineY = doc.y;

  doc.strokeColor('#000000')
    .lineWidth(0.6)
    .moveTo(margin, lineY)
    .lineTo(margin + contentWidth, lineY)
    .stroke();

  doc.moveDown(0.35);
};

const calculateTotalExperienceYears = (experiences) => {
  const totalMonths = experiences.reduce((monthsTotal, experience) => {
    if (!experience.duration || !experience.duration.includes('-')) return monthsTotal;

    const [startText, endText] = experience.duration.split('-').map((part) => part.trim());
    const parseDate = (dateText) => {
      if (!dateText) return null;
      if (dateText.toLowerCase() === 'present') return new Date();

      const parsedDate = new Date(dateText);
      return Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
    };

    const startDate = parseDate(startText);
    const endDate = parseDate(endText);
    if (!startDate || !endDate) return monthsTotal;

    const durationMonths = (endDate.getFullYear() - startDate.getFullYear()) * 12
      + endDate.getMonth() - startDate.getMonth();

    return durationMonths > 0 ? monthsTotal + durationMonths : monthsTotal;
  }, 0);

  return Number((totalMonths / 12).toFixed(1));
};

const getSkillCategoryName = (category, categoriesById) => {
  if (category && typeof category === 'object' && category.name) {
    return category.name;
  }

  if (!category) {
    return 'General';
  }

  const categoryId = String(category._id || category);
  return categoriesById.get(categoryId)
    || (/^[a-f\d]{24}$/i.test(categoryId) ? 'General' : categoryId);
};

const getCurrentRole = (experiences, position) => {
  const actualPosition = position?.actualPosition?.trim()
    || experiences?.at(-1)?.title?.trim()
    || 'Senior Software Engineer';
  const technicalPosition = position ? position.technicalPosition?.trim() : 'Angular Developer';

  return [actualPosition, technicalPosition].filter(Boolean).join(' | ');
};

// ============================================
// @desc    Generate ATS-Friendly PDF Resume
// @route   GET /api/resumes/generate-ats
// ============================================
const generateATSResume = async (req, res) => {
  try {

    // ============================================
    // FETCH ALL RESUME DATA
    // ============================================
    const [
      contact, experiences, skills, skillCategories, projects, projectCategories, educations, services, position
    ] = await Promise.all([
      Contact.findOne(),
      Experience.find({ isActive: true }),
      Skill.find(),
      SkillCategory.find().select('_id name'),
      Project.find(),
      ProjectCategory.find().select('_id name'),
      Education.find(),
      Service.find(),
      Position.findOne({ isActive: true }).sort({ updatedAt: -1 }),
    ]);
    const categoriesById = new Map(
      skillCategories.map((category) => [String(category._id), category.name])
    );
    const projectCategoriesById = new Map(
      projectCategories.map((category) => [String(category._id), category.name])
    );
    const currentRole = getCurrentRole(experiences, position);

    // ============================================
    // CREATE PDF DOCUMENT
    // ============================================
    const doc = new PDFDocument({
      size: 'A4',
      margin: 36,
      info: {
        Title: contact
          ? `${contact.firstName}_${contact.lastName}_Resume_Angular.pdf`
          : 'ATS_Resume.pdf',

        Author: contact
          ? `${contact.firstName} ${contact.lastName}`
          : 'Portfolio Owner',

        Subject: 'ATS Friendly Resume',

        Keywords: 'Resume, Software Engineer, Angular Developer, Portfolio'
      }
    });

    // Stream error handling to catch runtime pipe crashes safely
    doc.on('error', (err) => {
      console.error('PDFKit Stream Error:', err);
      if (!res.headersSent) {
        res.status(500).json({ success: false, message: 'Error generating PDF stream', error: err.message });
      }
    });

    // Load bundled Calibri TTF files (Linux production is case-sensitive).
    if (!registerCalibriFonts(doc)) {
      doc.registerFont('Calibri', 'Helvetica');
      doc.registerFont('Calibri-Bold', 'Helvetica-Bold');
      doc.registerFont('Calibri-Italic', 'Helvetica-Oblique');
      doc.registerFont('Calibri-BoldItalic', 'Helvetica-BoldOblique');
    }

    // ============================================
    // RESPONSE HEADERS
    // ============================================
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${contact ? `${contact.firstName}_${contact.lastName}` : 'Resume'}_Resume_Angular.pdf"`
    );

    // ============================================
    // PIPE PDF TO RESPONSE
    // ============================================
    doc.pipe(res);

    // ============================================
    // PAGE SETTINGS & CONTENT GENERATION
    // ============================================
    const margin = 36;
    const contentWidth = doc.page.width - (margin * 2);

    // HEADER / CONTACT INFORMATION
    if (contact) {
      const fullName = `${contact.firstName || ''} ${contact.lastName || ''}`.trim().toUpperCase();

      doc.font('Calibri-Bold')
        .fontSize(18)
        .fillColor('#000000')
        .text(fullName || 'RESUME', { align: 'center' });

      doc.font('Calibri')
        .fontSize(10.5)
        .fillColor('#222222')
        .text(currentRole, { align: 'center' });

      doc.moveDown(0.3);

      const contactDetails = [contact.email, contact.phone, contact.address].filter(Boolean).join('  |  ');
      if (contactDetails) {
        doc.font('Calibri')
          .fontSize(9.5)
          .fillColor('#333333')
          .text(contactDetails, { align: 'center' });
      }

      const links = [
        contact.linkedin ? `LinkedIn: ${contact.linkedin}` : '',
        contact.github ? `Website: ${contact.portfolioURL}` : ''
      ].filter(Boolean).join('  |  ');

      if (links) {
        doc.moveDown(0.15);
        doc.font('Calibri')
          .fontSize(9)
          .fillColor('#0056b3')
          .text(links, { align: 'center' });
      }
      doc.moveDown(0.4);
    } else {
      doc.font('Calibri-Bold')
        .fontSize(18)
        .fillColor('#000000')
        .text('RESUME', { align: 'center' });
      doc.moveDown(0.4);
    }

    // 1. PROFESSIONAL SUMMARY
    drawSectionHeader(doc, '1. Professional Summary', margin, contentWidth);
    doc.font('Calibri').fontSize(9.5).fillColor('#222222');

    // let summaryText = 'Results-driven technical professional with comprehensive experience in designing, building, and maintaining scalable web applications and software solutions. Demonstrated expertise in front-end and back-end architectures, database design, API integrations, and delivering high-impact technical services.';
    const totalExperienceYears = calculateTotalExperienceYears(experiences);
    const experienceLabel = totalExperienceYears === 1 ? 'year' : 'years';
    const summaryText = `Accomplished Senior Software Engineer with ${totalExperienceYears} ${experienceLabel} of professional experience designing, building, and scaling high-performance web applications using Angular v14-21, TypeScript, and modern front-end architectures. Proven expertise in optimizing CI/CD pipelines, integrating RESTful APIs and payment gateways, and collaborating with cross-functional Agile teams to deliver enterprise-grade solutions across document management, HRM, loan tracking systems, healthcare, various portals and enterprise domains.`;

    // if (services && services.length > 0) {
    //   const serviceTrue = services.filter(service => service.isActive);
    //   const serviceTitles = serviceTrue.map(service => service.title).filter(Boolean).join(', ');
    //   if (serviceTitles) {
    //     summaryText += ` Core competencies include: ${serviceTitles}.`;
    //   }
    // }

    doc.text(summaryText, margin, doc.y, { align: 'justify', width: contentWidth, lineGap: 2 });
    doc.moveDown(0.4);

    // 2. PROFESSIONAL EXPERIENCE
    drawSectionHeader(doc, '2. Work Experience', margin, contentWidth);
    if (experiences && experiences.length > 0) {
      const activeExperiences = experiences.filter(exp => exp.isActive);
      activeExperiences.forEach((exp) => {
        if (doc.y > doc.page.height - 80) { doc.addPage(); }
        const currentY = doc.y;
        const titleText = `${exp.title || ''}${exp.company ? ` - ${exp.company}` : ''}`;
        const durationText = exp.duration || '';

        doc.font('Calibri-Bold').fontSize(10);
        const titleHeight = doc.heightOfString(titleText, { width: contentWidth - 120 });
        doc.font('Calibri-Italic').fontSize(9);
        const durationHeight = doc.heightOfString(durationText, { width: 120 });

        doc.font('Calibri-Bold').fontSize(10).fillColor('#000000').text(titleText, margin, currentY, { width: contentWidth - 120 });
        doc.font('Calibri-Italic').fontSize(9).fillColor('#555555').text(durationText, margin, currentY, { width: contentWidth, align: 'right' });

        doc.y = currentY + Math.max(titleHeight, durationHeight);
        doc.moveDown(0.25);

        if (exp.description) {
          doc.font('Calibri').fontSize(9.5).fillColor('#222222');
          const lines = exp.description.split('\n').filter(line => line.trim().length > 0);
          lines.forEach((line) => {
            const cleanLine = line.replace(/^[-•*]\s*/, '');
            doc.text(`• ${cleanLine}`, { indent: 4, width: contentWidth, lineGap: 1.5 });
          });
        }
        doc.moveDown(0.4);
      });
    } else {
      doc.font('Calibri-Italic').fontSize(9.5).fillColor('#555555').text('No experience entries available.');
    }

    // 3. TECHNOLOGY STACK
    drawSectionHeader(doc, '3. Technology Stack', margin, contentWidth);
    const activeSkills = skills.filter(skill => skill.isActive);
    if (activeSkills.length > 0) {
      const skillGroups = new Map();
      activeSkills.forEach((skill) => {
        const category = getSkillCategoryName(skill.category, categoriesById);
        if (!skillGroups.has(category)) { skillGroups.set(category, []); }
        if (skill.name) { skillGroups.get(category).push(skill.name); }
      });

      skillGroups.forEach((categorySkills, category) => {
        if (doc.y > doc.page.height - 60) { doc.addPage(); }
        doc.font('Calibri-Bold').fontSize(9).fillColor('#222222').text(`• ${category}: `, { continued: true, indent: 4 });
        doc.font('Calibri').fontSize(9).fillColor('#222222').text(categorySkills.join(', '));
        doc.moveDown(0.2);
      });
    } else {
      doc.font('Calibri-Italic').fontSize(9.5).fillColor('#555555').text('No skills listed.');
    }

    // 4. KEY PROJECTS
    doc.moveDown(0.5);
    drawSectionHeader(doc, '4. Key Projects', margin, contentWidth);
    const onResumeProjects = projects.filter(project => project.showOnResume && project.isActive);

    if (onResumeProjects && onResumeProjects.length > 0) {
      onResumeProjects.forEach((project) => {
        if (doc.y > doc.page.height - 80) { doc.addPage(); }
        const currentY = doc.y;
        const projectCategoryId = project.category?._id || project.category;
        const projectCategoryName = projectCategoryId
          ? projectCategoriesById.get(String(projectCategoryId))
          : null;

        doc.font('Calibri-Bold').fontSize(10).fillColor('#000000').text(`${project.title || ''}`, margin, currentY);
        doc.moveDown(0.2);

        if (projectCategoryName || project.clientName) {
          const metaInfo = [
            projectCategoryName ? `Category: ${projectCategoryName}` : '',
            project.clientName ? `Client: ${project.clientName}` : '',
            project.teamSize ? `Team Size: ${project.teamSize}` : ''
          ].filter(Boolean).join(' | ');
          doc.font('Calibri-Italic').fontSize(8.5).fillColor('#444444').text(metaInfo);
          doc.moveDown(0.2);
        }

        if (project.tools && (Array.isArray(project.tools) ? project.tools.length > 0 : project.tools)) {
          const toolsString = Array.isArray(project.tools) ? project.tools.join(', ') : project.tools;
          doc.font('Calibri-Bold').fontSize(9).fillColor('#222222').text('Technologies: ', { continued: true })
            .font('Calibri').text(toolsString);
        }

        if (project.showLink && project.link) {
          doc.font('Calibri-Bold').fontSize(8.5).fillColor('#0056b3').text(`Link: ${project.link}`);
        }

        if (project.desc) {
          doc.font('Calibri').fontSize(9.5).fillColor('#222222');
          const descList = Array.isArray(project.desc) ? project.desc : String(project.desc).split('\n');
          descList.forEach((description) => {
            if (description && description.trim()) {
              const cleanDescription = description.replace(/^[-•*]\s*/, '');
              doc.text(`• ${cleanDescription}`, { indent: 4, width: contentWidth, lineGap: 1.5 });
            }
          });
        }
        doc.moveDown(0.5);
      });
    } else {
      doc.font('Calibri-Italic').fontSize(9.5).fillColor('#555555').text('No projects listed.');
    }

    // 5. EDUCATION
    drawSectionHeader(doc, '5. Education', margin, contentWidth);

    if (educations && educations.length > 0) {
      const activeEducations = educations.filter(edu => edu.isActive);
      activeEducations.forEach((edu) => {
        if (doc.y > doc.page.height - 60) {
          doc.addPage();
        }

        const currentY = doc.y;

        const titleText = edu.title || '';
        const institutionText = edu.institution ? ` - ${edu.institution}` : '';
        const durationText = edu.duration || '';

        const leftWidth = contentWidth - 120;

        // Calculate heights
        doc.font('Calibri-Bold').fontSize(10);

        const titleWidth = doc.widthOfString(titleText);

        doc.font('Calibri').fontSize(10);

        const institutionWidth = doc.widthOfString(institutionText);

        // Calculate total education text height
        const educationHeight = doc.heightOfString(
          `${titleText}${institutionText}`, { width: leftWidth, }
        );

        doc.font('Calibri-Italic').fontSize(9);

        const durationHeight = doc.heightOfString(durationText, { width: 120, });

        // Title - Bold
        doc.font('Calibri-Bold')
          .fontSize(9)
          .fillColor('#000000')
          .text(titleText, margin, currentY, { continued: true, });

        // Institution - Regular
        doc.font('Calibri')
          .fontSize(9)
          .fillColor('#000000')
          .text(institutionText, { width: leftWidth, continued: false, });

        // Duration - Italic and right aligned
        doc.font('Calibri-Italic')
          .fontSize(9)
          .fillColor('#555555')
          .text(durationText, margin, currentY, { width: contentWidth, align: 'right', });

        // Set correct Y position
        doc.y = currentY + Math.max(educationHeight, durationHeight);

        doc.moveDown(0.2);
      });
    } else {
      doc.font('Calibri-Italic').fontSize(9.5).fillColor('#555555').text('No education records available.');
    }

    // 6. LANGUAGES
    doc.moveDown(0.3);
    drawSectionHeader(doc, '6. Languages', margin, contentWidth);
    doc.font('Calibri').fontSize(9.5).fillColor('#222222').text(
      '• English (Professional Working Proficiency)   • Hindi (Full Professional Proficiency)   • Marathi (Native / Bilingual Proficiency)',
      { width: contentWidth, lineGap: 1.5 }
    );

    // FINISH PDF
    doc.end();

  } catch (error) {
    console.error('Error generating ATS PDF resume:', error);
    if (!res.headersSent) {
      res.status(500).json({ success: false, message: 'Server error generating resume', error: error.message });
    }
  }
};

// ============================================
// @desc    Generate cover letter PDF
// @route   GET /api/resumes/generate-cover-letter?companyName=Company&subject=Application for Developer
// ============================================
const generateCoverLetter = async (req, res) => {
  try {
    const companyName = String(req.query.companyName || '').trim();
    const subject = String(req.query.subject || '').trim();

    if (!companyName) {
      return res.status(400).json({
        success: false,
        message: 'Company name is a required query parameter',
      });
    }

    if (!subject) {
      return res.status(400).json({
        success: false,
        message: 'Subject is a required query parameter',
      });
    }

    const [contact, skills, skillCategories, experiences, projects, position] = await Promise.all([
      Contact.findOne(),
      Skill.find({ isActive: true }),
      SkillCategory.find().select('_id name'),
      Experience.find({ isActive: true }),
      Project.find({ isActive: true, showOnResume: true }),
      Position.findOne({ isActive: true }).sort({ updatedAt: -1 }),
    ]);

    if (!contact) {
      return res.status(404).json({ success: false, message: 'Contact details not found' });
    }

    const fullName = `${contact.firstName || ''} ${contact.lastName || ''}`.trim();
    const currentRole = getCurrentRole(experiences, position);
    const categoriesById = new Map(
      skillCategories.map((category) => [String(category._id), category.name])
    );
    const skillNames = [...new Set(skills.map((skill) => skill.name).filter(Boolean))];
    const frontendSkills = [...new Set(skills
      .filter((skill) => /front.?end|web|ui/i.test(getSkillCategoryName(skill.category, categoriesById)))
      .map((skill) => skill.name)
      .filter(Boolean))];
    const backendSkills = [...new Set(skills
      .filter((skill) => /back.?end|server|database|api/i.test(getSkillCategoryName(skill.category, categoriesById)))
      .map((skill) => skill.name)
      .filter(Boolean))];
    const project = projects.find((entry) => /lifeline suite/i.test(entry.title)) || projects[0];
    const projectName = project?.title || 'Lifeline Suite';
    const positionTitle = subject
      .replace(/^application\s+for\s+/i, '')
      .replace(/\s+position$/i, '')
      .trim() || currentRole;
    const totalExperienceYears = calculateTotalExperienceYears(experiences);
    const experienceYears = Math.max(1, Math.round(totalExperienceYears));
    const experienceText = totalExperienceYears > 0
      ? `around ${experienceYears} ${experienceYears === 1 ? 'year' : 'years'}`
      : 'professional';
    const frontendSkillsText = (frontendSkills.length > 0 ? frontendSkills : skillNames).join(', ');
    const backendSkillsText = backendSkills.join(', ');
    const frontendSkillsClause = frontendSkillsText
      ? ` using ${frontendSkillsText} and related frontend technologies`
      : ' using modern frontend technologies';
    const backendSkillsParagraph = backendSkillsText
      ? `I also have hands-on experience with ${backendSkillsText}, and deployment workflows.`
      : 'I also have hands-on experience with deployment workflows and full-stack application development.';
    const currentDate = new Date();
    const formattedDate = `${String(currentDate.getDate()).padStart(2, '0')} ${currentDate.toLocaleString('en-US', { month: 'long' })} ${currentDate.getFullYear()}`;

    const doc = new PDFDocument({
      size: 'A4',
      margin: 54,
      info: {
        Title: `${fullName || 'Cover Letter'} - ${companyName}`,
        Author: fullName || 'Portfolio Owner',
        Subject: subject,
      },
    });

    doc.on('error', (error) => {
      console.error('Cover letter PDF stream error:', error);
      if (!res.headersSent) {
        res.status(500).json({ success: false, message: 'Error generating cover letter PDF' });
      } else {
        res.destroy(error);
      }
    });

    if (!registerCalibriFonts(doc)) {
      doc.registerFont('Calibri', 'Helvetica');
      doc.registerFont('Calibri-Bold', 'Helvetica-Bold');
      doc.registerFont('Calibri-Italic', 'Helvetica-Oblique');
      doc.registerFont('Calibri-BoldItalic', 'Helvetica-BoldOblique');
    }

    const firstName = String(contact.firstName || '').trim().replace(/[^a-z0-9_-]/gi, '_');
    const lastName = String(contact.lastName || '').trim().replace(/[^a-z0-9_-]/gi, '_');
    const safeFileName = [firstName, lastName].filter(Boolean).join('_') || 'Cover_Letter';
    const downloadFileName = `${safeFileName}_Cover_Letter.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${downloadFileName}"`);
    doc.pipe(res);

    const margin = 54;
    const contentWidth = doc.page.width - margin * 2;
    const locationAndPortfolio = [
      contact.address,
      contact.portfolioURL ? `Portfolio: ${contact.portfolioURL}` : '',
    ].filter(Boolean).join('  |  ');

    doc.font('Calibri-Bold').fontSize(18).fillColor('#17365d')
      .text(fullName || 'Portfolio Owner', margin, margin, { width: contentWidth });
    doc.font('Calibri').fontSize(10).fillColor('#45546a')
      .text(currentRole, { width: contentWidth });

    if (locationAndPortfolio) {
      doc.moveDown(0.8);
      doc.font('Calibri').fontSize(8.5).fillColor('#365f91').text(locationAndPortfolio, { width: contentWidth });
    }

    doc.moveDown(0.8);
    const headerRuleY = doc.y;
    doc.strokeColor('#c7d2df').lineWidth(0.8)
      .moveTo(margin, headerRuleY).lineTo(margin + contentWidth, headerRuleY).stroke();
    doc.moveDown(1.4);

    doc.font('Calibri').fontSize(10).fillColor('#17212f').text(formattedDate, { width: contentWidth });
    doc.moveDown(1.2);
    doc.text('Hiring Manager', { width: contentWidth });
    doc.moveDown(0.7);
    doc.text(companyName, { width: contentWidth });
    doc.moveDown(1.5);

    doc.font('Calibri-Bold').fontSize(10).fillColor('#17365d')
      .text(`Subject: ${subject}`, { width: contentWidth });
    doc.moveDown(1.4);

    doc.font('Calibri').fontSize(10).fillColor('#17212f');
    doc.text('Dear Hiring Manager,', { width: contentWidth });
    doc.moveDown(0.8);

    doc.text(
      `I am writing to express my interest in the ${positionTitle} position at your organization. `
      + `With ${experienceText} experience in the IT industry, I specialize in building modern, responsive, and user-focused web applications${frontendSkillsClause}.`,
      { width: contentWidth, lineGap: 2, align: 'left' }
    );
    doc.moveDown(0.8);

    doc.text(
      `My experience includes developing enterprise and business applications, implementing new features, resolving production issues, improving user interfaces, and working with reusable and maintainable frontend architecture. In my current project, ${projectName}, I contribute to a large-scale healthcare solution covering clinical, administrative, and operational workflows, including Patient Admission, Clinical Services, EMR, Diagnostics, Pharmacy, and Inventory modules.`,
      { width: contentWidth, lineGap: 2, align: 'left' }
    );
    doc.moveDown(0.8);

    doc.text(
      `${backendSkillsParagraph} This full-stack exposure helps me understand how frontend applications communicate with backend services and real-world business systems.`,
      { width: contentWidth, lineGap: 2, align: 'left' }
    );
    doc.moveDown(0.8);

    doc.text(
      'I take particular interest in creating polished interfaces that work consistently across desktop, tablet, and mobile devices. I enjoy improving existing applications as much as building new features, with a focus on clean code, usability, performance, maintainability, and a consistent user experience.',
      { width: contentWidth, lineGap: 2, align: 'left' }
    );
    doc.moveDown(0.8);

    doc.text(
      `I would welcome the opportunity to bring my Angular and frontend development experience to your team and contribute to challenging products while continuing to grow technically. `
      + (contact.portfolioURL
        ? 'My portfolio, which showcases my projects and technical interests, is available at '
        : 'My portfolio showcases my projects and technical interests.'),
      { width: contentWidth, lineGap: 2, align: 'left', continued: Boolean(contact.portfolioURL) }
    );
    if (contact.portfolioURL) {
      doc.fillColor('#0056b3')
        .text(contact.portfolioURL, { continued: true, link: contact.portfolioURL })
        .fillColor('#17212f')
        .text('.', { width: contentWidth, lineGap: 2, align: 'left' });
    }
    doc.moveDown(0.8);

    doc.text(
      'Thank you for considering my application. I would appreciate the opportunity to discuss how my experience and skills can contribute to your organization.',
      { width: contentWidth, lineGap: 2, align: 'left' }
    );
    doc.moveDown(0.8);
    doc.text('Sincerely,', { width: contentWidth });
    doc.moveDown(0.3);
    doc.font('Calibri-Bold').text(fullName || 'Portfolio Owner', { width: contentWidth });
    doc.font('Calibri').text(currentRole, { width: contentWidth });

    doc.end();
  } catch (error) {
    console.error('Error generating cover letter PDF:', error);
    if (!res.headersSent) {
      res.status(500).json({ success: false, message: 'Server error generating cover letter', error: error.message });
    }
  }
};

module.exports = {
  generateATSResume,
  generateCoverLetter
};