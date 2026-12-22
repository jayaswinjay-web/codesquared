#!/usr/bin/env node
'use strict';

// Dependency-free integrity checks for the public learning datasets.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');

function readArray(relativePath) {
  const absolutePath = path.join(root, relativePath);
  let value;
  try { value = JSON.parse(fs.readFileSync(absolutePath, 'utf8')); }
  catch (error) { throw new Error(relativePath + ': could not parse JSON (' + error.message + ')'); }
  assert.ok(Array.isArray(value), relativePath + ': expected the root value to be an array');
  assert.ok(value.length > 0, relativePath + ': dataset must not be empty');
  return value;
}

function checkUniqueIds(items, label) {
  const seen = new Set();
  for (const [index, item] of items.entries()) {
    assert.ok(item && typeof item === 'object' && !Array.isArray(item), label + '[' + index + ']: expected an object');
    assert.equal(typeof item.id, 'string', label + '[' + index + ']: id must be a string');
    assert.ok(item.id.trim(), label + '[' + index + ']: id must not be empty');
    assert.ok(!seen.has(item.id), label + ': duplicate id "' + item.id + '"');
    seen.add(item.id);
  }
}

function checkString(value, label) {
  assert.equal(typeof value, 'string', label + ': expected a string');
  assert.ok(value.trim(), label + ': must not be empty');
}

function validateProblems(problems) {
  checkUniqueIds(problems, 'problems');
  const difficulties = new Set(['Beginner', 'Easy', 'Medium', 'Hard']);
  for (const [index, problem] of problems.entries()) {
    const label = 'problems[' + index + '] (' + problem.id + ')';
    for (const field of ['title', 'statement']) checkString(problem[field], label + '.' + field);
    assert.ok(difficulties.has(problem.difficulty), label + ': unsupported difficulty "' + problem.difficulty + '"');
    assert.ok(Array.isArray(problem.topics) && problem.topics.length > 0, label + '.topics: expected a non-empty array');
    problem.topics.forEach((topic, i) => checkString(topic, label + '.topics[' + i + ']'));
    for (const field of ['examples', 'tests']) {
      assert.ok(Array.isArray(problem[field]) && problem[field].length > 0, label + '.' + field + ': expected a non-empty array');
      problem[field].forEach((test, i) => {
        assert.ok(test && typeof test === 'object' && !Array.isArray(test), label + '.' + field + '[' + i + ']: expected an object');
        assert.equal(typeof test.input, 'string', label + '.' + field + '[' + i + '].input: expected a string');
        assert.equal(typeof test.output, 'string', label + '.' + field + '[' + i + '].output: expected a string');
      });
    }
    assert.ok(Array.isArray(problem.supportedLanguages) && problem.supportedLanguages.length > 0, label + '.supportedLanguages: expected a non-empty array');
    assert.ok(problem.starterCode && typeof problem.starterCode === 'object' && !Array.isArray(problem.starterCode), label + '.starterCode: expected an object');
    for (const language of problem.supportedLanguages) checkString(problem.starterCode[language], label + '.starterCode.' + language);
  }
}

function validateLessons(lessons) {
  checkUniqueIds(lessons, 'lessons');
  for (const [index, lesson] of lessons.entries()) {
    const label = 'lessons[' + index + '] (' + lesson.id + ')';
    for (const field of ['track', 'title', 'description', 'code', 'lang']) checkString(lesson[field], label + '.' + field);
    for (const field of ['summary', 'syntax', 'output', 'explanation']) checkString(lesson[field], label + '.' + field);
    for (const field of ['objectives', 'sections', 'keyPoints', 'pitfalls', 'exercises', 'quiz']) {
      assert.ok(Array.isArray(lesson[field]) && lesson[field].length > 0, label + '.' + field + ': expected a non-empty array');
    }
    lesson.objectives.forEach((value, i) => checkString(value, label + '.objectives[' + i + ']'));
    lesson.sections.forEach((section, i) => {
      assert.ok(section && typeof section === 'object', label + '.sections[' + i + ']: expected an object');
      for (const field of ['heading', 'body']) checkString(section[field], label + '.sections[' + i + '].' + field);
    });
    lesson.keyPoints.forEach((value, i) => checkString(value, label + '.keyPoints[' + i + ']'));
    lesson.pitfalls.forEach((value, i) => checkString(value, label + '.pitfalls[' + i + ']'));
    lesson.exercises.forEach((exercise, i) => {
      assert.ok(exercise && typeof exercise === 'object', label + '.exercises[' + i + ']: expected an object');
      for (const field of ['prompt', 'hint', 'solution']) checkString(exercise[field], label + '.exercises[' + i + '].' + field);
    });
    lesson.quiz.forEach((question, i) => {
      const qlabel = label + '.quiz[' + i + ']';
      assert.ok(question && typeof question === 'object', qlabel + ': expected an object');
      checkString(question.question, qlabel + '.question');
      checkString(question.explanation, qlabel + '.explanation');
      assert.ok(Array.isArray(question.options) && question.options.length === 4, qlabel + '.options: expected exactly 4 options');
      question.options.forEach((option, oi) => checkString(option, qlabel + '.options[' + oi + ']'));
      assert.ok(Number.isInteger(question.answer) && question.answer >= 0 && question.answer < 4, qlabel + '.answer: expected an index 0-3');
    });
  }
}

const problems = readArray('data/problems.json');
const lessons = readArray('data/lessons.json');
const sheets = readArray('data/sheets.json');

function validateSheets(sheets, problems) {
  checkUniqueIds(sheets, 'sheets');
  const problemIds = new Set(problems.map((p) => p.id));
  for (const [index, sheet] of sheets.entries()) {
    const label = 'sheets[' + index + '] (' + sheet.id + ')';
    for (const field of ['name', 'summary']) checkString(sheet[field], label + '.' + field);
    assert.ok(Array.isArray(sheet.problems) && sheet.problems.length >= 5, label + '.problems: expected at least 5 problem ids');
    const seen = new Set();
    sheet.problems.forEach((id, i) => {
      assert.equal(typeof id, 'string', label + '.problems[' + i + ']: expected a string');
      assert.ok(!seen.has(id), label + ': duplicate problem id "' + id + '"');
      assert.ok(problemIds.has(id), label + ': unknown problem id "' + id + '"');
      seen.add(id);
    });
    if (sheet.category !== undefined) {
      assert.ok(['practice', 'company-style'].includes(sheet.category), label + '.category: expected practice or company-style');
    }
  }
}

function validateEditorials(editorials, problems) {
  assert.ok(editorials && typeof editorials === 'object' && !Array.isArray(editorials), 'editorials: expected an object keyed by problem id');
  for (const problem of problems) {
    const label = 'editorials[' + problem.id + ']';
    const e = editorials[problem.id];
    assert.ok(e && typeof e === 'object' && !Array.isArray(e), label + ': missing editorial');
    assert.ok(Array.isArray(e.hints) && e.hints.length >= 3, label + '.hints: expected at least 3 hints');
    e.hints.forEach((h, i) => checkString(h, label + '.hints[' + i + ']'));
    checkString(e.approach, label + '.approach');
    assert.ok(Array.isArray(e.steps) && e.steps.length >= 3, label + '.steps: expected at least 3 steps');
    e.steps.forEach((s, i) => checkString(s, label + '.steps[' + i + ']'));
    checkString(e.solution, label + '.solution');
    assert.equal(e.solution, problem.starterCode.python, label + '.solution: must match the verified Python starter code');
    if (e.videoUrl !== undefined) assert.equal(typeof e.videoUrl, 'string', label + '.videoUrl: expected a string');
  }
}

validateProblems(problems);
validateLessons(lessons);
validateSheets(sheets, problems);
const editorials = JSON.parse(fs.readFileSync(path.join(root, 'data/editorials.json'), 'utf8'));
validateEditorials(editorials, problems);
console.log('Content validation passed: ' + problems.length + ' problems, ' + lessons.length + ' lessons, ' + sheets.length + ' practice sheets and ' + Object.keys(editorials).length + ' editorials.');
