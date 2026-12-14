module.exports = {
  testEnvironment: 'node',
  coverageDirectory: 'coverage',
  collectCoverageFrom: [
    'src/**/*.js',
    '!src/renderer/**', // Skip renderer (requires Electron context)
  ],
  testMatch: ['**/tests/**/*.test.js'],
  verbose: true,
};
