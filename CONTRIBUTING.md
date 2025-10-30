# Contributing to NSFW AI Companion Chatbot

Thank you for your interest in contributing! This document provides guidelines and instructions for contributing to the project.

## Code of Conduct

- Be respectful and inclusive
- Provide constructive feedback
- Focus on the code, not the person
- Help others learn and grow

## Getting Started

1. **Fork the repository** on GitHub
2. **Clone your fork** locally:
   ```bash
   git clone https://github.com/yourusername/nsfw-ai-companion-chatbot.git
   cd nsfw-ai-companion-chatbot
   ```
3. **Create a feature branch**:
   ```bash
   git checkout -b feature/your-feature-name
   ```
4. **Set up development environment**:
   ```bash
   bash scripts/setup.sh
   ```

## Development Workflow

### Backend Development

```bash
cd backend
npm run dev
```

- Uses nodemon for auto-reload
- API runs on http://localhost:8000
- Check logs for errors

### Frontend Development

```bash
cd frontend
npm run dev
```

- Vite dev server with HMR
- Frontend runs on http://localhost:3000
- Fast refresh on file changes

### Making Changes

1. **Follow existing code style**
   - Use consistent indentation (2 spaces)
   - Use meaningful variable names
   - Add comments for complex logic

2. **Write clean code**
   - Keep functions small and focused
   - Use async/await over callbacks
   - Handle errors gracefully

3. **Test your changes**
   - Test locally before committing
   - Verify all features work as expected
   - Check for console errors/warnings

## Commit Guidelines

### Commit Message Format

```
<type>(<scope>): <subject>

<body>

<footer>
```

### Types

- **feat**: New feature
- **fix**: Bug fix
- **docs**: Documentation changes
- **style**: Code style changes (formatting, missing semicolons, etc)
- **refactor**: Code refactoring without feature changes
- **perf**: Performance improvements
- **test**: Adding or updating tests
- **chore**: Build process, dependencies, etc

### Examples

```
feat(chat): add streaming response support

Implement WebSocket streaming for real-time message chunks.
Improves UX by showing response as it's generated.

Closes #123
```

```
fix(api): handle Ollama connection timeout

Add retry logic with exponential backoff for Ollama requests.
Fixes issue where API crashes on Ollama unavailability.
```

## Pull Request Process

1. **Update your branch** with latest main:
   ```bash
   git fetch origin
   git rebase origin/main
   ```

2. **Push your changes**:
   ```bash
   git push origin feature/your-feature-name
   ```

3. **Create a Pull Request** on GitHub with:
   - Clear title and description
   - Reference to related issues
   - Screenshots/videos if applicable
   - List of changes made

4. **Address feedback** from reviewers

5. **Merge** once approved

## Code Review Checklist

When reviewing code, check:

- [ ] Code follows project style guide
- [ ] Changes are well-documented
- [ ] No unnecessary dependencies added
- [ ] Tests pass and coverage is maintained
- [ ] Performance impact is acceptable
- [ ] Security implications are considered
- [ ] Backwards compatibility is maintained

## Testing

### Backend Tests

```bash
cd backend
npm test
```

### Frontend Tests

```bash
cd frontend
npm test
```

### Manual Testing

1. Test in development environment
2. Test on multiple browsers (Chrome, Firefox, Safari)
3. Test on mobile devices
4. Test with different Ollama models
5. Test error scenarios

## Documentation

When adding features, update:

1. **README.md** - If user-facing
2. **docs/ARCHITECTURE.md** - If architectural changes
3. **docs/API.md** - If API changes
4. **Code comments** - For complex logic
5. **Inline documentation** - JSDoc for functions

### Documentation Format

```javascript
/**
 * Send a chat message to Ollama
 * @param {string} model - Model name (e.g., 'dolphin-mixtral')
 * @param {Array} messages - Array of message objects
 * @param {boolean} stream - Whether to stream response
 * @returns {Promise<Object>} Response object
 */
async function chat(model, messages, stream = false) {
  // Implementation
}
```

## Issue Reporting

### Bug Reports

Include:
- Clear description of the bug
- Steps to reproduce
- Expected behavior
- Actual behavior
- Screenshots/logs
- Environment (OS, browser, Node version)

### Feature Requests

Include:
- Clear description of the feature
- Use cases and benefits
- Proposed implementation (optional)
- Related issues or discussions

## Project Structure

```
nsfw-ai-companion-chatbot/
├── backend/              # Express.js API
│   ├── src/
│   │   ├── main.js      # Entry point
│   │   ├── ollama_client.js
│   │   ├── memory_manager.js
│   │   └── personality.js
│   └── tests/
├── frontend/            # React PWA
│   ├── src/
│   │   ├── components/
│   │   ├── services/
│   │   └── App.jsx
│   └── public/
├── docs/               # Documentation
├── scripts/            # Setup and utility scripts
└── docker-compose.yml
```

## Key Files to Know

- **Backend Entry**: `backend/src/main.js`
- **API Routes**: `backend/src/main.js` (routes defined inline)
- **Frontend Entry**: `frontend/src/App.jsx`
- **State Management**: `frontend/src/store.js`
- **API Client**: `frontend/src/services/api.js`
- **Personality System**: `backend/src/personality.js`

## Common Tasks

### Adding a New API Endpoint

1. Define route in `backend/src/main.js`
2. Add handler function
3. Document in `docs/API.md`
4. Add frontend API call in `frontend/src/services/api.js`
5. Update frontend component to use endpoint

### Adding a New Component

1. Create file in `frontend/src/components/`
2. Use functional component with hooks
3. Export as default
4. Import and use in parent component
5. Add to Storybook (if available)

### Adding a New Personality

1. Add to `PERSONALITIES` in `backend/src/personality.js`
2. Add to UI options in `frontend/src/components/Settings.jsx`
3. Test with different content intensities
4. Document in README

### Fixing a Bug

1. Create issue describing the bug
2. Create feature branch from issue
3. Write test that reproduces bug
4. Fix the bug
5. Verify test passes
6. Submit PR with reference to issue

## Performance Guidelines

- Keep bundle size under 500KB (gzipped)
- Lazy load components when possible
- Optimize database queries
- Cache Ollama responses when appropriate
- Use pagination for large lists
- Minimize re-renders in React

## Security Guidelines

- Never commit secrets or API keys
- Validate all user input
- Use HTTPS in production
- Keep dependencies updated
- Follow OWASP guidelines
- Report security issues privately

## Release Process

1. Update version in `package.json`
2. Update `CHANGELOG.md`
3. Create release notes
4. Tag release on GitHub
5. Build and push Docker images
6. Deploy to production

## Getting Help

- **Questions**: Open a discussion on GitHub
- **Bugs**: Open an issue with bug report template
- **Features**: Open an issue with feature request template
- **Chat**: Join our Discord/Slack (if available)

## Recognition

Contributors will be recognized in:
- `CONTRIBUTORS.md` file
- Release notes
- GitHub contributors page

## License

By contributing, you agree that your contributions will be licensed under the MIT License.

---

Thank you for contributing to make this project better! 🎉
