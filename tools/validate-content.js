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
  }
}

const problems = readArray('data/problems.json');
const lessons = readArray('data/lessons.json');
validateProblems(problems);
validateLessons(lessons);
console.log('Content validation passed: ' + problems.length + ' problems and ' + lessons.length + ' lessons.');
