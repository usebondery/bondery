//! Run budgets. They are constants, not settings.

pub const MAX_IMPORTS_PER_RUN: usize = 200;
pub const MAX_IMPORT_BATCH: usize = 100;
pub const MAX_ENRICH_PER_RUN: usize = 25;
pub const MAX_ENRICH_PER_DAY: u32 = 70;
/// After this many failed profiles in a row, a run opens no more.
pub const MAX_ENRICH_FAILURES_IN_ROW: u32 = 3;
pub const ENRICH_GAP_MIN_SECS: u64 = 20;
pub const ENRICH_GAP_MAX_SECS: u64 = 45;

/// Split candidates into import batches of at most 100, and at most 200 items.
#[must_use]
pub fn import_batches<T>(items: &[T]) -> Vec<&[T]> {
    let capped = items.len().min(MAX_IMPORTS_PER_RUN);
    items[..capped].chunks(MAX_IMPORT_BATCH).collect()
}

/// How many enrichments this run may still send.
#[must_use]
pub fn enrich_allowance(already_today: u32, sent_this_run: u32) -> u32 {
    let run_left = u32::try_from(MAX_ENRICH_PER_RUN)
        .unwrap_or(25)
        .saturating_sub(sent_this_run);
    let day_left = MAX_ENRICH_PER_DAY.saturating_sub(already_today);
    run_left.min(day_left)
}

/// Pause between enrichments, 20–45 seconds.
#[must_use]
pub const fn enrich_gap_seconds(seed: u64) -> u64 {
    let span = ENRICH_GAP_MAX_SECS - ENRICH_GAP_MIN_SECS + 1;
    ENRICH_GAP_MIN_SECS + (seed % span)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn import_batches_cap_at_200_and_100() {
        let items: Vec<u32> = (0..250).collect();
        let batches = import_batches(&items);
        assert_eq!(batches.len(), 2);
        assert_eq!(batches[0].len(), 100);
        assert_eq!(batches[1].len(), 100);
        let three: Vec<u32> = (0..3).collect();
        let one = import_batches(&three);
        assert_eq!(one.len(), 1);
        assert_eq!(one[0].len(), 3);
    }

    #[test]
    fn enrich_allowance_honours_run_and_day_caps() {
        assert_eq!(enrich_allowance(0, 0), 25);
        assert_eq!(enrich_allowance(60, 0), 10);
        assert_eq!(enrich_allowance(0, 25), 0);
        assert_eq!(enrich_allowance(70, 0), 0);
    }

    #[test]
    fn enrich_gap_stays_between_20_and_45() {
        assert_eq!(enrich_gap_seconds(0), 20);
        assert_eq!(enrich_gap_seconds(25), 45);
        assert_eq!(enrich_gap_seconds(26), 20);
        for seed in 0..80 {
            let gap = enrich_gap_seconds(seed);
            assert!((20..=45).contains(&gap), "{gap}");
        }
    }
}
