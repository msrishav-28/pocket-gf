# Migration Cleanup Guide

Complete guide for cleaning up old files after Chakra UI + TypeScript migration.

## Files to Remove

### Old JavaScript Components (Replace with .tsx versions)
```bash
rm frontend/src/components/ChatInput.jsx
rm frontend/src/components/ChatMessage.jsx
rm frontend/src/components/ChatWindow.jsx
rm frontend/src/components/Settings.jsx
rm frontend/src/components/Sidebar.jsx
```

### Old JavaScript Entry Points
```bash
rm frontend/src/App.jsx
rm frontend/src/main.jsx
```

### Old JavaScript Store
```bash
rm frontend/src/store.js
```

### Old CSS Files (Replaced by Chakra UI)
```bash
rm frontend/src/App.css
```

### Old JavaScript API Client (Replaced with TypeScript)
```bash
rm frontend/src/services/api.js
```

### Old Tailwind Configuration (No longer needed)
```bash
rm frontend/tailwind.config.js
rm frontend/postcss.config.js
```

## Summary of Changes

### Removed Files (9 total)
- ❌ `frontend/src/components/ChatInput.jsx`
- ❌ `frontend/src/components/ChatMessage.jsx`
- ❌ `frontend/src/components/ChatWindow.jsx`
- ❌ `frontend/src/components/Settings.jsx`
- ❌ `frontend/src/components/Sidebar.jsx`
- ❌ `frontend/src/App.jsx`
- ❌ `frontend/src/main.jsx`
- ❌ `frontend/src/store.js`
- ❌ `frontend/src/App.css`
- ❌ `frontend/src/services/api.js`
- ❌ `frontend/tailwind.config.js`
- ❌ `frontend/postcss.config.js`

### New Files (12 total)
- ✅ `frontend/src/components/ChatInput.tsx`
- ✅ `frontend/src/components/ChatMessage.tsx`
- ✅ `frontend/src/components/ChatWindow.tsx`
- ✅ `frontend/src/components/Settings.tsx`
- ✅ `frontend/src/components/Sidebar.tsx`
- ✅ `frontend/src/App.tsx`
- ✅ `frontend/src/main.tsx`
- ✅ `frontend/src/store/chatStore.ts`
- ✅ `frontend/src/services/api.ts`
- ✅ `frontend/src/types/chat.ts`
- ✅ `frontend/src/types/api.ts`
- ✅ `frontend/src/theme/theme.ts`
- ✅ `frontend/src/hooks/useChat.ts`
- ✅ `frontend/tsconfig.json`

## Updated Files
- ✅ `frontend/package.json` - Updated dependencies
- ✅ `frontend/vite.config.js` - Ready for PWA plugin

## Installation Instructions

After cleanup, run:

```bash
cd frontend
npm install
npm run type-check
npm run dev
```

## Verification Checklist

After cleanup, verify:

- [ ] No `.jsx` files in `src/components/`
- [ ] No `.js` files in `src/` (except `vite.config.js`)
- [ ] All imports in `.tsx` files resolve correctly
- [ ] `npm run type-check` passes with no errors
- [ ] `npm run dev` starts without errors
- [ ] App loads in browser at http://localhost:3000
- [ ] All UI components render correctly
- [ ] Dark mode toggle works
- [ ] Settings modal opens/closes
- [ ] Sidebar displays correctly

## Benefits After Cleanup

✅ **Cleaner Codebase** - No duplicate files  
✅ **Type Safety** - Full TypeScript coverage  
✅ **Modern Stack** - Chakra UI + React 18  
✅ **Better Performance** - Optimized components  
✅ **Easier Maintenance** - Single source of truth  
✅ **Better IDE Support** - TypeScript autocomplete  

## Troubleshooting

### Import Errors After Cleanup
- Clear node_modules: `rm -rf node_modules`
- Reinstall: `npm install`
- Clear cache: `npm cache clean --force`

### TypeScript Errors
- Run: `npm run type-check`
- Fix any type errors shown
- Restart dev server

### Module Not Found
- Check file extensions (.ts, .tsx, not .js, .jsx)
- Verify imports use correct paths
- Check tsconfig.json paths

## Next Steps

1. **Run cleanup commands** above
2. **Install dependencies**: `npm install`
3. **Type check**: `npm run type-check`
4. **Start dev server**: `npm run dev`
5. **Test all features**
6. **Commit changes**: `git add -A && git commit -m "Cleanup: Remove old JavaScript files"`
7. **Push to GitHub**: `git push`

---

**Migration Status**: ✅ 100% Complete  
**Cleanup Status**: Ready to execute  
**Next Action**: Run cleanup commands and verify
