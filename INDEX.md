# Project Index & Navigation Guide

Complete navigation guide for the NSFW AI Companion Chatbot project.

## 📚 Documentation

### Getting Started
- **[README.md](README.md)** - Main project documentation with features and overview
- **[QUICKSTART.md](QUICKSTART.md)** - Fast setup guide (5 minutes to running)
- **[PROJECT_SUMMARY.md](PROJECT_SUMMARY.md)** - Complete project overview and structure

### Setup & Deployment
- **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** - Production deployment guide
  - Local development setup
  - Docker Compose deployment
  - Hybrid cloud deployment
  - Security hardening
  - Monitoring & logging
  - Troubleshooting

### Development
- **[CONTRIBUTING.md](CONTRIBUTING.md)** - Contribution guidelines
  - Development workflow
  - Code style
  - Commit conventions
  - Pull request process
  - Testing requirements

- **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** - System design
  - Three-tier architecture
  - Component details
  - Data flow
  - Performance considerations
  - Scaling strategy

- **[docs/API.md](docs/API.md)** - API documentation
  - All endpoints
  - Request/response examples
  - WebSocket guide
  - Error handling
  - Rate limiting

### Testing & Quality
- **[TESTING.md](TESTING.md)** - Comprehensive testing guide
  - Manual test cases
  - API testing
  - Performance testing
  - Browser compatibility
  - Security testing

### Project Management
- **[CHANGELOG.md](CHANGELOG.md)** - Version history and releases
- **[LICENSE](LICENSE)** - MIT License

---

## 🗂️ Project Structure

### Root Files
```
├── README.md                 # Main documentation
├── QUICKSTART.md            # Quick start guide
├── CONTRIBUTING.md          # Contribution guidelines
├── CHANGELOG.md             # Version history
├── PROJECT_SUMMARY.md       # Project overview
├── TESTING.md               # Testing guide
├── INDEX.md                 # This file
├── LICENSE                  # MIT License
├── .gitignore               # Git ignore rules
└── docker-compose.yml       # Docker orchestration
```

### Backend (`/backend`)
```
backend/
├── package.json             # Dependencies
├── Dockerfile               # Docker image
├── .env.example             # Environment template
└── src/
    ├── main.js              # Express server & routes
    ├── ollama_client.js     # Ollama integration
    ├── memory_manager.js    # Conversation storage
    └── personality.js       # Personality system
```

### Frontend (`/frontend`)
```
frontend/
├── package.json             # Dependencies
├── Dockerfile               # Docker image
├── .env.example             # Environment template
├── vite.config.js           # Vite configuration
├── tailwind.config.js       # TailwindCSS config
├── postcss.config.js        # PostCSS config
├── index.html               # HTML entry point
├── src/
│   ├── main.jsx             # React entry
│   ├── App.jsx              # Root component
│   ├── App.css              # Global styles
│   ├── store.js             # Zustand state
│   ├── components/
│   │   ├── ChatMessage.jsx
│   │   ├── ChatInput.jsx
│   │   ├── ChatWindow.jsx
│   │   ├── Sidebar.jsx
│   │   └── Settings.jsx
│   └── services/
│       └── api.js           # API client
└── public/
    ├── manifest.json        # PWA manifest
    └── sw.js                # Service Worker
```

### Documentation (`/docs`)
```
docs/
├── ARCHITECTURE.md          # System design
├── API.md                   # API documentation
└── DEPLOYMENT.md            # Deployment guide
```

### Scripts (`/scripts`)
```
scripts/
├── setup.sh                 # Setup automation
└── download_models.sh       # Model download
```

### GitHub (`/.github`)
```
.github/
├── workflows/
│   └── ci.yml               # CI/CD pipeline
└── ISSUE_TEMPLATE/
    ├── bug_report.md
    ├── feature_request.md
    └── pull_request_template.md
```

---

## 🚀 Quick Navigation

### I want to...

#### Get Started
1. Read [QUICKSTART.md](QUICKSTART.md)
2. Run `docker-compose up -d`
3. Open http://localhost:3000

#### Understand the Architecture
1. Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
2. Review [PROJECT_SUMMARY.md](PROJECT_SUMMARY.md)
3. Check [docs/API.md](docs/API.md)

#### Deploy to Production
1. Read [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
2. Choose deployment option (Docker, Hybrid Cloud, etc.)
3. Follow step-by-step instructions

#### Contribute Code
1. Read [CONTRIBUTING.md](CONTRIBUTING.md)
2. Fork repository
3. Create feature branch
4. Follow commit conventions
5. Submit pull request

#### Test the Application
1. Read [TESTING.md](TESTING.md)
2. Follow manual test cases
3. Run automated tests
4. Report issues with templates

#### Modify Backend
1. Check [backend/src/main.js](backend/src/main.js) for routes
2. Review [docs/API.md](docs/API.md) for endpoints
3. Update [backend/src/personality.js](backend/src/personality.js) for personalities
4. Modify [backend/src/memory_manager.js](backend/src/memory_manager.js) for storage

#### Modify Frontend
1. Check [frontend/src/App.jsx](frontend/src/App.jsx) for main component
2. Review [frontend/src/components/](frontend/src/components/) for UI components
3. Update [frontend/src/services/api.js](frontend/src/services/api.js) for API calls
4. Modify [frontend/src/store.js](frontend/src/store.js) for state management

#### Add New Personality
1. Edit [backend/src/personality.js](backend/src/personality.js)
2. Add to `PERSONALITIES` object
3. Update [frontend/src/components/Settings.jsx](frontend/src/components/Settings.jsx)
4. Test with different content intensities

#### Add New API Endpoint
1. Add route in [backend/src/main.js](backend/src/main.js)
2. Document in [docs/API.md](docs/API.md)
3. Add client method in [frontend/src/services/api.js](frontend/src/services/api.js)
4. Use in frontend component

#### Fix a Bug
1. Create issue with bug report template
2. Create feature branch from issue
3. Fix in appropriate file
4. Add test case in [TESTING.md](TESTING.md)
5. Submit PR with issue reference

#### Report an Issue
1. Use bug report template: [.github/ISSUE_TEMPLATE/bug_report.md](.github/ISSUE_TEMPLATE/bug_report.md)
2. Provide environment details
3. Include error messages
4. Describe steps to reproduce

#### Request a Feature
1. Use feature request template: [.github/ISSUE_TEMPLATE/feature_request.md](.github/ISSUE_TEMPLATE/feature_request.md)
2. Describe use cases
3. Suggest implementation
4. Discuss benefits

---

## 📖 Documentation by Topic

### API & Integration
- [docs/API.md](docs/API.md) - Complete API reference
- [backend/src/ollama_client.js](backend/src/ollama_client.js) - Ollama integration
- [frontend/src/services/api.js](frontend/src/services/api.js) - Frontend API client

### Database & Storage
- [backend/src/memory_manager.js](backend/src/memory_manager.js) - Database schema and queries
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#database-schema) - Schema documentation

### UI & Components
- [frontend/src/components/](frontend/src/components/) - All React components
- [frontend/src/App.css](frontend/src/App.css) - Global styles
- [frontend/tailwind.config.js](frontend/tailwind.config.js) - TailwindCSS configuration

### State Management
- [frontend/src/store.js](frontend/src/store.js) - Zustand store
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#data-flow) - Data flow documentation

### Personality & Content
- [backend/src/personality.js](backend/src/personality.js) - Personality system
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#personality-system) - Personality documentation

### Deployment & DevOps
- [docker-compose.yml](docker-compose.yml) - Docker orchestration
- [backend/Dockerfile](backend/Dockerfile) - Backend image
- [frontend/Dockerfile](frontend/Dockerfile) - Frontend image
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) - Deployment guide
- [.github/workflows/ci.yml](.github/workflows/ci.yml) - CI/CD pipeline

### Security
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#security-hardening) - Security hardening
- [CONTRIBUTING.md](CONTRIBUTING.md#security-guidelines) - Security guidelines
- [TESTING.md](TESTING.md#security-testing) - Security testing

### Performance
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#performance-considerations) - Performance guide
- [TESTING.md](TESTING.md#performance-testing) - Performance testing
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#cost-optimization) - Optimization tips

---

## 🔧 Configuration Files

### Backend Configuration
- [backend/.env.example](backend/.env.example) - Environment template
- [backend/package.json](backend/package.json) - Dependencies

### Frontend Configuration
- [frontend/.env.example](frontend/.env.example) - Environment template
- [frontend/package.json](frontend/package.json) - Dependencies
- [frontend/vite.config.js](frontend/vite.config.js) - Build configuration
- [frontend/tailwind.config.js](frontend/tailwind.config.js) - Styling configuration

### Project Configuration
- [docker-compose.yml](docker-compose.yml) - Docker services
- [.gitignore](.gitignore) - Git ignore rules

### GitHub Configuration
- [.github/workflows/ci.yml](.github/workflows/ci.yml) - CI/CD pipeline
- [.github/ISSUE_TEMPLATE/bug_report.md](.github/ISSUE_TEMPLATE/bug_report.md) - Bug template
- [.github/ISSUE_TEMPLATE/feature_request.md](.github/ISSUE_TEMPLATE/feature_request.md) - Feature template
- [.github/pull_request_template.md](.github/pull_request_template.md) - PR template

---

## 📋 Checklists

### Pre-Development
- [ ] Read [QUICKSTART.md](QUICKSTART.md)
- [ ] Run setup: `bash scripts/setup.sh`
- [ ] Start services: `docker-compose up -d`
- [ ] Verify health: `curl http://localhost:8000/health`

### Pre-Commit
- [ ] Code follows style guide
- [ ] No console errors
- [ ] Tests pass
- [ ] Documentation updated
- [ ] Commit message follows convention

### Pre-Pull Request
- [ ] Branch is up-to-date with main
- [ ] All tests passing
- [ ] No breaking changes
- [ ] Documentation complete
- [ ] PR template filled out

### Pre-Release
- [ ] All tests passing
- [ ] Security review complete
- [ ] Performance acceptable
- [ ] Documentation updated
- [ ] Changelog updated
- [ ] Version bumped

---

## 🔗 External Resources

### Tools & Technologies
- [Ollama](https://ollama.ai) - LLM serving
- [Express.js](https://expressjs.com) - Backend framework
- [React](https://react.dev) - Frontend framework
- [Vite](https://vitejs.dev) - Build tool
- [TailwindCSS](https://tailwindcss.com) - Styling
- [Zustand](https://github.com/pmndrs/zustand) - State management
- [Docker](https://www.docker.com) - Containerization

### Deployment Platforms
- [Vercel](https://vercel.com) - Frontend hosting
- [Netlify](https://netlify.com) - Frontend hosting
- [DigitalOcean](https://digitalocean.com) - VPS
- [Vast.ai](https://vast.ai) - GPU instances
- [RunPod](https://runpod.io) - GPU instances

### Learning Resources
- [Express.js Guide](https://expressjs.com/en/guide/routing.html)
- [React Documentation](https://react.dev/learn)
- [WebSocket Guide](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket)
- [SQLite Documentation](https://www.sqlite.org/docs.html)
- [Docker Guide](https://docs.docker.com/get-started/)

---

## 📞 Support & Help

### Documentation
- [README.md](README.md) - Main documentation
- [QUICKSTART.md](QUICKSTART.md) - Quick start
- [docs/](docs/) - Detailed guides

### Issue Tracking
- [Bug Report Template](.github/ISSUE_TEMPLATE/bug_report.md)
- [Feature Request Template](.github/ISSUE_TEMPLATE/feature_request.md)

### Contributing
- [CONTRIBUTING.md](CONTRIBUTING.md) - Contribution guide
- [TESTING.md](TESTING.md) - Testing guide

---

## 📊 Project Statistics

- **Backend Files**: 4 core modules
- **Frontend Components**: 5 main components
- **Documentation Files**: 8 guides
- **Configuration Files**: 12 files
- **Total Lines of Code**: ~2,500+
- **Test Coverage**: Comprehensive manual tests

---

## 🎯 Next Steps

1. **New Users**: Start with [QUICKSTART.md](QUICKSTART.md)
2. **Developers**: Read [CONTRIBUTING.md](CONTRIBUTING.md)
3. **DevOps**: Check [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
4. **Testers**: Review [TESTING.md](TESTING.md)
5. **Architects**: Study [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

---

**Last Updated**: 2024-01-15  
**Version**: 1.0.0  
**Status**: ✅ Complete & Ready for Use
