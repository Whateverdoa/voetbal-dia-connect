import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { useMutation } from 'convex/react';
import { MatchControls } from './MatchControls';

const mockUseMutation = vi.mocked(useMutation);

describe('MatchControls', () => {
  const mockStartMatch = vi.fn();
  const mockNextQuarter = vi.fn();
  const mockResumeHalftime = vi.fn();
  const mockRemoveLastGoal = vi.fn();
  const mockOnGoalClick = vi.fn();
  const mockOnSubClick = vi.fn();
  const defaultMatchId = 'match123' as any;
  beforeEach(() => {
    vi.clearAllMocks();
    // Map mutation references to their mocks by the string key from convex-api mock
    const mutationMap: Record<string, ReturnType<typeof vi.fn>> = {
      'matchActions:start': mockStartMatch,
      'matchActions:nextQuarter': mockNextQuarter,
      'matchActions:resumeFromHalftime': mockResumeHalftime,
      'matchActions:removeLastGoal': mockRemoveLastGoal,
    };
    (mockUseMutation as any).mockImplementation((ref: any) => {
      return mutationMap[ref as string] ?? vi.fn();
    });
    mockRemoveLastGoal.mockResolvedValue({ removedGoal: {} });
    mockNextQuarter.mockResolvedValue(undefined);
  });

  const defaultProps = {
    matchId: defaultMatchId,
    status: 'live' as const,
    currentQuarter: 1,
    quarterCount: 4,
    homeScore: 0,
    awayScore: 0,
    onGoalClick: mockOnGoalClick,
    onSubClick: mockOnSubClick,
  };

  describe('Undo Goal Button — visibility', () => {
    it('does NOT show undo button when score is 0-0', () => {
      render(<MatchControls {...defaultProps} homeScore={0} awayScore={0} />);
      expect(screen.queryByText('Laatste doelpunt ongedaan maken')).not.toBeInTheDocument();
    });

    it('shows undo button when home team has scored', () => {
      render(<MatchControls {...defaultProps} homeScore={2} awayScore={0} />);
      expect(screen.getByText('Laatste doelpunt ongedaan maken')).toBeInTheDocument();
    });

    it('shows undo button when away team has scored', () => {
      render(<MatchControls {...defaultProps} homeScore={0} awayScore={1} />);
      expect(screen.getByText('Laatste doelpunt ongedaan maken')).toBeInTheDocument();
    });

    it('shows undo button when both teams have scored', () => {
      render(<MatchControls {...defaultProps} homeScore={3} awayScore={2} />);
      expect(screen.getByText('Laatste doelpunt ongedaan maken')).toBeInTheDocument();
    });
  });

  describe('Undo Goal Button — two-step confirmation', () => {
    it('shows confirm/cancel after first tap', () => {
      render(<MatchControls {...defaultProps} homeScore={1} awayScore={0} />);

      fireEvent.click(screen.getByText('Laatste doelpunt ongedaan maken'));

      expect(screen.getByText('Ja, verwijder')).toBeInTheDocument();
      expect(screen.getByText('Annuleren')).toBeInTheDocument();
    });

    it('cancels and returns to initial state on Annuleren', () => {
      render(<MatchControls {...defaultProps} homeScore={1} awayScore={0} />);

      fireEvent.click(screen.getByText('Laatste doelpunt ongedaan maken'));
      fireEvent.click(screen.getByText('Annuleren'));

      expect(screen.getByText('Laatste doelpunt ongedaan maken')).toBeInTheDocument();
      expect(screen.queryByText('Ja, verwijder')).not.toBeInTheDocument();
    });

    it('calls removeLastGoal on confirm', async () => {
      render(<MatchControls {...defaultProps} homeScore={1} awayScore={0} />);

      fireEvent.click(screen.getByText('Laatste doelpunt ongedaan maken'));
      fireEvent.click(screen.getByText('Ja, verwijder'));

      await waitFor(() => {
        expect(mockRemoveLastGoal).toHaveBeenCalledWith({
          matchId: defaultMatchId,
        });
      });
    });
  });

  describe('Undo Goal Button — touch targets', () => {
    it('undo button has minimum 44px touch target', () => {
      render(<MatchControls {...defaultProps} homeScore={1} awayScore={0} />);
      const button = screen.getByText('Laatste doelpunt ongedaan maken');
      expect(button).toHaveClass('min-h-[44px]');
    });

    it('confirm button has minimum 44px touch target', () => {
      render(<MatchControls {...defaultProps} homeScore={1} awayScore={0} />);
      fireEvent.click(screen.getByText('Laatste doelpunt ongedaan maken'));
      expect(screen.getByText('Ja, verwijder')).toHaveClass('min-h-[44px]');
    });
  });

  describe('Live match controls', () => {
    it('shows GOAL and Wissel buttons during live match', () => {
      render(<MatchControls {...defaultProps} status="live" />);
      expect(screen.getByText('GOAL!')).toBeInTheDocument();
      expect(screen.getByText('Wissel')).toBeInTheDocument();
    });

    it('hides GOAL button when scoring capability is disabled', () => {
      render(
        <MatchControls
          {...defaultProps}
          status="live"
          canAddGoals={false}
          canDoSubstitutions
        />
      );
      expect(screen.queryByText('GOAL!')).not.toBeInTheDocument();
      expect(screen.getByText('Wissel')).toBeInTheDocument();
    });

    it('hides Wissel button when substitution capability is disabled', () => {
      render(
        <MatchControls
          {...defaultProps}
          status="live"
          canAddGoals
          canDoSubstitutions={false}
        />
      );
      expect(screen.getByText('GOAL!')).toBeInTheDocument();
      expect(screen.queryByText('Wissel')).not.toBeInTheDocument();
    });

    it('hides primary action row when both capabilities are disabled', () => {
      render(
        <MatchControls
          {...defaultProps}
          status="live"
          canAddGoals={false}
          canDoSubstitutions={false}
        />
      );
      expect(screen.queryByText('GOAL!')).not.toBeInTheDocument();
      expect(screen.queryByText('Wissel')).not.toBeInTheDocument();
    });

    it('calls onGoalClick when GOAL button is clicked', () => {
      render(<MatchControls {...defaultProps} status="live" />);
      fireEvent.click(screen.getByText('GOAL!'));
      expect(mockOnGoalClick).toHaveBeenCalledTimes(1);
    });

    it('calls onSubClick when Wissel button is clicked', () => {
      render(<MatchControls {...defaultProps} status="live" />);
      fireEvent.click(screen.getByText('Wissel'));
      expect(mockOnSubClick).toHaveBeenCalledTimes(1);
    });
  });

  describe('Quarter label — universal rest flow', () => {
    it('shows "Einde kwart 1" for quarter 1 of 4', () => {
      render(<MatchControls {...defaultProps} currentQuarter={1} quarterCount={4} />);
      expect(screen.getByText('Einde kwart 1')).toBeInTheDocument();
    });

    it('shows "Einde kwart 2" for quarter 2 of 4', () => {
      render(<MatchControls {...defaultProps} currentQuarter={2} quarterCount={4} />);
      expect(screen.getByText('Einde kwart 2')).toBeInTheDocument();
    });

    it('shows "Einde kwart 3" for quarter 3 of 4', () => {
      render(<MatchControls {...defaultProps} currentQuarter={3} quarterCount={4} />);
      expect(screen.getByText('Einde kwart 3')).toBeInTheDocument();
    });

    it('shows "Einde wedstrijd" for final quarter', () => {
      render(<MatchControls {...defaultProps} currentQuarter={4} quarterCount={4} />);
      expect(screen.getByText('Einde wedstrijd')).toBeInTheDocument();
    });

    it('shows "Einde eerste helft" for half 1 of 2', () => {
      render(<MatchControls {...defaultProps} currentQuarter={1} quarterCount={2} />);
      expect(screen.getByText('Einde eerste helft')).toBeInTheDocument();
    });

    it('shows "Einde wedstrijd" for half 2 of 2', () => {
      render(<MatchControls {...defaultProps} currentQuarter={2} quarterCount={2} />);
      expect(screen.getByText('Einde wedstrijd')).toBeInTheDocument();
    });
  });

  describe('Einde wedstrijd — twee stappen', () => {
    it('toont bevestiging na eerste tik op Einde wedstrijd', () => {
      render(<MatchControls {...defaultProps} currentQuarter={4} quarterCount={4} />);
      fireEvent.click(screen.getByText('Einde wedstrijd'));
      expect(screen.getByText('Is de wedstrijd echt afgelopen?')).toBeInTheDocument();
      expect(screen.getByText('Ja, beëindigen')).toBeInTheDocument();
      expect(mockNextQuarter).not.toHaveBeenCalled();
    });

    it('roept nextQuarter pas aan na Ja, beëindigen', async () => {
      render(<MatchControls {...defaultProps} currentQuarter={4} quarterCount={4} />);
      fireEvent.click(screen.getByText('Einde wedstrijd'));
      await waitFor(() => expect(screen.getByText('Ja, beëindigen')).toBeEnabled());
      fireEvent.click(screen.getByText('Ja, beëindigen'));
      await waitFor(() => {
        expect(mockNextQuarter).toHaveBeenCalledTimes(1);
      });
      expect(mockNextQuarter.mock.calls[0][0].matchId).toBe(defaultMatchId);
    });

    it.each([
      { currentQuarter: 1, quarterCount: 2, label: 'eerste helft', subject: 'de eerste helft' },
      { currentQuarter: 1, quarterCount: 4, label: 'kwart 1', subject: 'kwart 1' },
      { currentQuarter: 2, quarterCount: 4, label: 'kwart 2', subject: 'kwart 2' },
      { currentQuarter: 3, quarterCount: 4, label: 'kwart 3', subject: 'kwart 3' },
    ])('beëindigt $label alleen na een bewuste bevestiging', async ({ currentQuarter, quarterCount, label, subject }) => {
      render(<MatchControls {...defaultProps} currentQuarter={currentQuarter} quarterCount={quarterCount} />);
      fireEvent.click(screen.getByRole('button', { name: `Einde ${label}` }));
      expect(screen.getByRole('alert')).toHaveTextContent(`Wil je ${subject} beëindigen?`);
      expect(mockNextQuarter).not.toHaveBeenCalled();

      const confirm = screen.getByRole('button', { name: 'Ja, beëindigen' });
      expect(confirm).toBeDisabled();
      fireEvent.click(confirm);
      expect(mockNextQuarter).not.toHaveBeenCalled();

      await waitFor(() => expect(confirm).toBeEnabled());
      fireEvent.click(confirm);
      await waitFor(() => {
        expect(mockNextQuarter).toHaveBeenCalledTimes(1);
      });
    });

    it('annuleert zonder de helft te stoppen', () => {
      render(<MatchControls {...defaultProps} currentQuarter={1} quarterCount={2} />);
      fireEvent.click(screen.getByRole('button', { name: 'Einde eerste helft' }));
      fireEvent.click(screen.getByRole('button', { name: 'Annuleren' }));
      expect(screen.getByRole('button', { name: 'Einde eerste helft' })).toBeEnabled();
      expect(mockNextQuarter).not.toHaveBeenCalled();
    });

    it('vergeet de bevestiging als de coach de klokbediening verliest', () => {
      const { rerender } = render(<MatchControls {...defaultProps} currentQuarter={1} quarterCount={2} />);
      fireEvent.click(screen.getByRole('button', { name: 'Einde eerste helft' }));
      rerender(<MatchControls {...defaultProps} currentQuarter={1} quarterCount={2} canControlClock={false} />);
      expect(screen.queryByRole('button', { name: 'Ja, beëindigen' })).not.toBeInTheDocument();
      rerender(<MatchControls {...defaultProps} currentQuarter={1} quarterCount={2} />);
      expect(screen.getByRole('button', { name: 'Einde eerste helft' })).toBeEnabled();
      expect(mockNextQuarter).not.toHaveBeenCalled();
    });
  });

  describe('Rest period — resume labels', () => {
    it('shows "Start kwart 2" during rest between Q1 and Q2', () => {
      render(<MatchControls {...defaultProps} status="halftime" currentQuarter={2} quarterCount={4} />);
      expect(screen.getByText('Start kwart 2')).toBeInTheDocument();
    });

    it('shows "Start kwart 3" during rest between Q2 and Q3', () => {
      render(<MatchControls {...defaultProps} status="halftime" currentQuarter={3} quarterCount={4} />);
      expect(screen.getByText('Start kwart 3')).toBeInTheDocument();
    });

    it('shows "Start kwart 4" during rest between Q3 and Q4', () => {
      render(<MatchControls {...defaultProps} status="halftime" currentQuarter={4} quarterCount={4} />);
      expect(screen.getByText('Start kwart 4')).toBeInTheDocument();
    });

    it('shows "Start tweede helft" for halves format', () => {
      render(<MatchControls {...defaultProps} status="halftime" currentQuarter={2} quarterCount={2} />);
      expect(screen.getByText('Start tweede helft')).toBeInTheDocument();
    });
  });
});

