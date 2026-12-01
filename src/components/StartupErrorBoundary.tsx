import { Component, type ReactNode } from 'react';
import { StartupError } from '../lib/startupDiagnostic';
import { StartupErrorScreen } from './StartupErrorScreen';

// Wraps the database provider in the root layout. React has no try/catch for
// drawing a screen; an "error boundary" is a class component that catches what
// the components below it throw. SQLiteProvider throws when the database
// cannot be opened or when initDatabase fails (see src/db/index.ts).
// Only a StartupError is ours; anything else is passed on to the next boundary
// up, so a real bug in a screen is not dressed up as a database problem.
export class StartupErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    const { error } = this.state;
    if (error === null) return this.props.children;
    if (error instanceof StartupError) return <StartupErrorScreen diagnostic={error.diagnostic} />;
    throw error;
  }
}
