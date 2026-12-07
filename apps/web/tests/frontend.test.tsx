import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Providers } from '@/components/Providers';
import HomePage from '@/app/page';
import LoginPage from '@/app/login/page';

describe('ClientSphere Frontend UI', () => {
  it('renders the redesigned ClientSphere homepage with custom visuals, interactive pipeline & roles, and no demo buttons', () => {
    render(
      <Providers>
        <HomePage />
      </Providers>
    );

    expect(screen.getByText(/Pipeline precision,/i)).toBeInTheDocument();
    expect(screen.getByText(/Interactive Pipeline Snapshot/i)).toBeInTheDocument();

    // Clicking another pipeline stage updates the preview panel
    fireEvent.click(screen.getByRole('button', { name: /Discovery/i }));
    expect(screen.getByText(/Vanguard GxP Partner Portal/i)).toBeInTheDocument();

    // Clicking another business role tab updates the RBAC detail panel
    fireEvent.click(screen.getByRole('button', { name: /Marketing User/i }));
    expect(screen.getByText(/Run idempotent CSV import batches/i)).toBeInTheDocument();

    // Ensure no demo quick-login shortcuts exist
    expect(screen.queryByText(/Demo Account/i)).not.toBeInTheDocument();
  });

  it('validates login inputs cleanly on invalid email submission', async () => {
    render(
      <Providers>
        <LoginPage />
      </Providers>
    );

    fireEvent.change(screen.getByLabelText(/Work Email/i), {
      target: { value: 'invalid-email' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/valid work email/i);
    });
  });
});
