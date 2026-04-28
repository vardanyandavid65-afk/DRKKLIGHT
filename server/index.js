require('dotenv').config();
const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const path = require('path');
const authRoutes = require('./routes/auth');
const quizRoutes = require('./routes/quizzes');
const articleRoutes = require('./routes/articles');
const executeRoutes = require('./routes/execute');

const app = express();
const PORT = process.env.PORT || 6001;

// Middleware
app.use(cors());
app.use(bodyParser.json());

const locales = {
    en: require('../locales/en.json'),
    hy: require('../locales/hy.json')
};

app.use((req, res, next) => {
    let lang = req.headers['accept-language'] || 'en';
    // Simple detection
    if (lang.includes('hy')) lang = 'hy'; 
    else lang = 'en';
    
    req.lang = lang;
    req.t = (key) => {
        return (locales[lang] && locales[lang][key]) || locales['en'][key] || key;
    };
    next();
});

// APIs will be mounted here later
app.use('/api/auth', authRoutes);
app.use('/api/snippets', require('./routes/snippets'));
app.use('/api/quizzes', quizRoutes);
app.use('/api/challenges', require('./routes/challenges'));
app.use('/api/articles', articleRoutes);
app.use('/api/execute', executeRoutes);
app.use('/api/ai', require('./routes/ai'));
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

const clientDistPath = path.resolve(__dirname, '../client/dist');
app.use(express.static(clientDistPath));

app.get(/^(?!\/api).*/, (req, res) => {
  res.sendFile(path.join(clientDistPath, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
