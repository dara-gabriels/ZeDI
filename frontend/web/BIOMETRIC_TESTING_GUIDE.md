# Biometric Login Testing Guide

## How to Test the Biometric Flow

### Step 1: Create an Account
1. Go to the Welcome screen
2. Click "Create Account"
3. Complete the full sign-up flow:
   - Email/Password
   - Phone verification
   - NIN verification
   - Personal details
   - Complete onboarding

### Step 2: Enable Biometric
1. After creating your account, you'll be logged in
2. Go to **Settings** (bottom nav → last icon)
3. Scroll to the **Security** section
4. Toggle **"Biometric Authentication"** ON
5. You should see a success toast: "Biometric login enabled"

### Step 3: Log Out
1. Scroll to the bottom of Settings
2. Click the **"Log Out"** button in the Danger Zone
3. Confirm logout

### Step 4: Test Biometric Login
1. You'll be redirected to the login screen
2. **IMPORTANT**: Check the browser console (F12) for these logs:
   - `Biometric enabled status: true`
   - `Auto-triggering biometric prompt` (after 500ms)
   - `BiometricPrompt isOpen: true`
   - `Auto-triggering authentication`

3. The biometric modal should appear automatically with:
   - Animated scanning rings
   - "Verifying Fingerprint..." message
   - Pulsing fingerprint icon

4. After ~1-2 seconds, you should be logged in automatically

### Step 5: Manual Trigger (if auto doesn't work)
1. If the auto-trigger doesn't work, you can manually click:
   - The gradient **"Sign in with Biometric"** button
   - It has a shimmer animation effect

## Debug Checklist

Check the browser console for these values:

```javascript
// Open browser console and run:
localStorage.getItem('zedi_fingerprint_enabled')  // Should be "true"
localStorage.getItem('zedi_auth_user')            // Should have user data
```

## Expected Console Logs

When biometric is working correctly, you should see:

```
Biometric enabled status: true
Auto-triggering biometric prompt
BiometricPrompt isOpen: true
Auto-triggering authentication
```

## Visual Indicators

When biometric is enabled on the login screen, you should see:
- ✅ Green pulsing dot next to "Biometric login enabled" text
- ✅ Gradient button with shimmer effect
- ✅ Help text: "The biometric prompt will appear automatically"

## Troubleshooting

**Biometric doesn't auto-trigger:**
1. Check localStorage values (see above)
2. Make sure you enabled it in Settings
3. Make sure you logged out (not just refreshed)
4. Try clicking the biometric button manually

**Biometric modal shows but doesn't authenticate:**
- This is expected! It's a simulated auth that takes 1 second
- It will automatically log you in after the animation

**Want to test failure:**
- Currently, the mock always succeeds
- To test failure, you can modify `AuthContext.tsx` → `loginWithFingerprint()` to return `false`
