# Backend Bug Report and Code Review

**Date**: October 31, 2025  
**Status**: Historical review notes; findings have not been verified against the current source.

This report retains backend-related findings from an earlier review. Reproduce each issue and confirm the current implementation before changing code.

## Findings

### 1. WebSocket message parsing may fail on invalid JSON

**Location**: `backend/src/main.js` (reported lines 295-392)

**Issue**: Incoming messages are parsed with `JSON.parse` without validating the payload first.

**Recommendation**: Handle parse failures and return a clear WebSocket error without crashing the connection.

### 2. Chat input validation may be incomplete

**Location**: `backend/src/main.js` (reported line 233)

**Issue**: The review reported that user input may not be validated before it is sent to the language model.

**Recommendation**: Validate that the message is present, non-empty, and within a defined size limit.

### 3. Database initialization errors may be unclear

**Location**: `backend/src/main.js` (reported line 34)

**Issue**: The review reported that database initialization failures may not produce a useful startup error.

**Recommendation**: Surface initialization failures and stop startup rather than continuing with an unusable database.

### 4. Conversation ID creation may not be validated

**Location**: `backend/src/main.js` (reported line 121)

**Issue**: The review reported no validation that a conversation ID was successfully created before it is used.

**Recommendation**: Check the result before continuing and report a failure if an ID was not created.

### 5. In-memory conversation cache may grow without a limit

**Location**: `backend/src/main.js` (reported line 37)

**Issue**: The review reported that cached conversations may remain in memory indefinitely.

**Recommendation**: Confirm cache lifecycle and add a bounded eviction policy if the issue still exists.

## Suggested Verification

1. Test malformed WebSocket payloads and confirm the server remains available.
2. Test empty and oversized chat messages.
3. Test database startup failure handling.
4. Test conversation creation failure handling.
5. Exercise cache growth and confirm its memory use is bounded.

## Review Boundary

The findings above are historical allegations and recommendations, not verified defects or completed fixes. Source paths and line numbers may have changed.
