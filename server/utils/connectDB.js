const mongoose = require('mongoose');

module.exports = async function connectDB(uri) {
  const connectionString = uri || process.env.MONGO_URI || 'mongodb://localhost:27017/grantha';
  
  try {
    await mongoose.connect(connectionString, { serverSelectionTimeoutMS: 2000 });
    console.log('MongoDB Connected to:', connectionString);
    try {
      const Query = require('../models/Query');
      const FAQ = require('../models/FAQ');
      await Promise.all([
        Query.ensureIndexes(),
        FAQ.ensureIndexes()
      ]);
      console.log('Query and FAQ full-text search indexes verified');
    } catch (err) {
      console.warn('Indexing warning (non-fatal):', err.message);
    }
  } catch (err) {
    console.warn('\n⚠️  Local MongoDB Connection Failed:', err.message);
    console.info('⚡ Attempting to spin up a self-healing in-memory MongoDB server as fallback...\n');
    
    try {
      const fs = require('fs');
      const path = require('path');
      const parentDir = path.join(__dirname, '..');
      
      // Clean up previous stale .db-memory-* folders from older runs
      if (fs.existsSync(parentDir)) {
        try {
          const files = fs.readdirSync(parentDir);
          for (const file of files) {
            if (file.startsWith('.db-memory-')) {
              try {
                fs.rmSync(path.join(parentDir, file), { recursive: true, force: true });
              } catch (e) {
                // Safely skip if folder is locked by another active server instance
              }
            }
          }
        } catch (dirErr) {
          console.warn('⚠️  Could not clean up stale database folders:', dirErr.message);
        }
      }

      // Create a unique database directory for this specific run to prevent EBUSY/lock conflicts
      const dbPath = path.join(parentDir, `.db-memory-${Date.now()}`);
      fs.mkdirSync(dbPath, { recursive: true });

      const { MongoMemoryServer } = require('mongodb-memory-server');
      const mongoServer = await MongoMemoryServer.create({
        instance: {
          dbPath: dbPath
        }
      });
      global.mongoServer = mongoServer; // Keep reference alive globally to prevent GC from stopping the server
      const mongoUri = mongoServer.getUri();
      
      console.log('✅ In-memory MongoDB Server started at:', mongoUri);
      await mongoose.connect(mongoUri);
      console.log('🎉 Connected to In-Memory Database successfully!');

      // Automatically seed the in-memory database so the app works out-of-the-box
      const User = require('../models/User');
      const FAQ = require('../models/FAQ');
      const Pin = require('../models/Pin');
      const parseFAQtxt = require('../parseFaqTxt');

      // Create admin user
      let admin = await User.findOne({ email: 'admin@faqapp.com' });
      if (!admin) {
        admin = await User.create({
          name: 'Admin',
          email: 'admin@faqapp.com',
          password: 'admin123',
          role: 'admin',
          reputation: 100,
          isVerified: true
        });
        console.log('👤 Created default admin user: admin@faqapp.com / admin123');
      }

      // Parse and seed FAQs
      const faqCount = await FAQ.countDocuments({});
      if (faqCount === 0) {
        const { sections, faqs } = parseFAQtxt();
        const faqDocs = faqs.map(faq => ({
          title: faq.title,
          description: faq.description,
          finalAnswer: faq.finalAnswer,
          tags: faq.tags,
          status: 'resolved',
          createdBy: admin._id
        }));
        
        const inserted = await FAQ.insertMany(faqDocs);
        console.log(`📦 Seeded in-memory database with ${inserted.length} FAQs across ${sections.length} categories!`);

        // Create default community board pins
        await Pin.create({
          type: 'announcement',
          title: 'Vicharanashala 2026 Summership is Live!',
          content: 'Welcome all interns! Please make sure to check ViBe LMS daily for course announcements and progress score updates.',
          pinnedBy: admin._id,
          order: 0
        });

        await Pin.create({
          type: 'overview',
          title: 'About FAQ App FAQ Portal',
          content: 'FAQ App is your student-driven community knowledge base. Search existing resolved FAQs first before raising new queries. Help peers by answering open queries in the forum!',
          pinnedBy: admin._id,
          order: 1
        });

        if (inserted.length > 0) {
          await Pin.create({
            type: 'faq',
            title: `Pinned FAQ: ${inserted[0].title}`,
            faqId: inserted[0]._id,
            pinnedBy: admin._id,
            order: 2
          });
        }
        console.log('📌 Created default community board pins!');
      }
    } catch (fallbackErr) {
      console.error('❌ Fallback in-memory MongoDB Server failed:', fallbackErr.message);
      process.exit(1);
    }
  }
};

