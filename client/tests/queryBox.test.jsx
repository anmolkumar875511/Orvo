import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ExampleQueries } from '../src/components/query/ExampleQueries.jsx';
import { QueryBox } from '../src/components/query/QueryBox.jsx';

function Harness({ onSubmit = vi.fn(), initial = '', ...rest }) {
  const [value, setValue] = useState(initial);
  return <QueryBox value={value} onChange={setValue} onSubmit={onSubmit} {...rest} />;
}

describe('QueryBox', () => {
  it('stays disabled until the question is long enough', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const button = screen.getByRole('button', { name: 'Research' });

    expect(button).toBeDisabled();
    await user.type(screen.getByLabelText('Your question'), 'hi');
    expect(button).toBeDisabled();
    await user.type(screen.getByLabelText('Your question'), ' there, friend');
    expect(button).toBeEnabled();
  });

  it('sends the trimmed question on click', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} initial="  Does sleep help memory?  " />);

    await user.click(screen.getByRole('button', { name: 'Research' }));
    expect(onSubmit).toHaveBeenCalledWith('Does sleep help memory?');
  });

  it('sends with Ctrl+Enter', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} initial="Does sleep help memory?" />);

    await user.click(screen.getByLabelText('Your question'));
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('does not send a question that is too short, even with the shortcut', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} initial="hey" />);

    await user.click(screen.getByLabelText('Your question'));
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows progress while starting and blocks double sends', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} initial="Does sleep help memory?" pending />);

    const button = screen.getByRole('button', { name: 'Starting…' });
    expect(button).toBeDisabled();
    await user.click(screen.getByLabelText('Your question'));
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows an error from the server', () => {
    render(<Harness initial="Does sleep help memory?" error="Database is not connected." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Database is not connected.');
  });
});

describe('ExampleQueries', () => {
  it('hands the chosen example to the page', async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    render(<ExampleQueries onPick={onPick} />);

    await user.click(screen.getByRole('button', { name: /Conflicting evidence/ }));
    expect(onPick).toHaveBeenCalledWith(expect.stringMatching(/intermittent fasting/));
    expect(screen.getAllByRole('button')).toHaveLength(3);
  });
});
