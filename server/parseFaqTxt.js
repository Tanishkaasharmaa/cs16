/**
 * parseFaqTxt.js — Parses faqs_json.json into structured FAQ data
 *
 * Modified to parse the structured JSON file directly, while keeping 
 * perfect backward compatibility with the database schema and seeder script.
 */

const fs = require('fs');
const path = require('path');

/**
 * Resolve FAQ.txt path.
 * Priority: FAQ_TXT_PATH env var > path relative to project root > ../../FAQ.txt
 */
function resolveFaqPath() {
  // 1. Explicit env override
  if (process.env.FAQ_TXT_PATH) {
    const envPath = path.resolve(process.env.FAQ_TXT_PATH);
    if (fs.existsSync(envPath)) return envPath;
    throw new Error(`FAQ_TXT_PATH is set to "${envPath}" but file does not exist.`);
  }

  // 2. Project root (cs16/) — the canonical location
  const projectRoot = path.resolve(__dirname, '..');
  const projectRootPath = path.join(projectRoot, 'FAQ.txt');
  if (fs.existsSync(projectRootPath)) return projectRootPath;

  // 3. Legacy external path (parent of cs16/)
  const legacyPath = path.resolve(__dirname, '../../FAQ.txt');
  if (fs.existsSync(legacyPath)) return legacyPath;

  // Nothing found — give a clear error listing the searched paths
  const searched = [projectRootPath, legacyPath].map(p => '  - ' + p).join('\n');
  throw new Error(
    `FAQ.txt not found. Searched:\n${searched}\n` +
    `Set the FAQ_TXT_PATH environment variable to the correct path, e.g.:\n` +
    `  FAQ_TXT_PATH=/path/to/FAQ.txt npm run seed`
  );
}

function parseFAQtxt() {
  const jsonPath = path.join(__dirname, '../../faqs_json.json');
  if (!fs.existsSync(jsonPath)) {
    throw new Error(`faqs_json.json not found at: ${jsonPath}`);
  }

  const rawData = fs.readFileSync(jsonPath, 'utf8');
  const faqsData = JSON.parse(rawData);

  // Map category numbers to their corresponding descriptive section titles
  const categoryTitles = {
    "1": "VINS",
    "2": "Timing and dates",
    "3": "NOC (No Objection Certificate)",
    "4": "Selection, offer letter, and certificate",
    "5": "Work, mentorship, and projects",
    "6": "Code of conduct — communication channels",
    "7": "Interviews Related",
    "8": "Certificate",
    "9": "Rosetta — your internship journal",
    "10": "Phase 1 — coursework, Vibe LMS, and live sessions",
    "11": "Yaksha Chat Related",
    "12": "ViBe Platform",
    "13": "Team Formation"
  };

  const sectionsMap = {};
  const faqs = [];
  const answerMap = {};

  for (const item of faqsData) {
    const catNum = parseInt(item.category, 10);
    const catTitle = categoryTitles[item.category] || `Category ${item.category}`;

    if (!sectionsMap[catNum]) {
      sectionsMap[catNum] = {
        number: catNum,
        title: catTitle,
        questions: []
      };
    }

    sectionsMap[catNum].questions.push({
      id: item.id,
      question: item.question
    });

    const sectionTag = catTitle
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .replace(/\s+/g, '-')
      .substring(0, 30);

    faqs.push({
      sectionNumber: catNum,
      sectionTitle: catTitle,
      questionId: item.id,
      title: item.question,
      description: item.question,
      finalAnswer: item.answer,
      tags: [sectionTag, item.id]
    });

    answerMap[item.id] = item.answer;
  }

  // Convert sectionsMap to a sorted array of sections
  const sections = Object.values(sectionsMap).sort((a, b) => a.number - b.number);

  return { sections, faqs, answerMap };
}

module.exports = parseFAQtxt;

