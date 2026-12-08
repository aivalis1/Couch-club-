import { Redirect } from 'expo-router';

/**
 * Google sign-in returns to couchclub://auth-callback. The sign-in screen
 * finishes the exchange; if the system opens this route too, go home.
 */
export default function AuthCallback() {
  return <Redirect href="/" />;
}
