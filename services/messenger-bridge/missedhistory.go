package main

import (
	"context"
	"sort"
	"time"

	"go.mau.fi/mautrix-meta/pkg/messagix/socket"
	"go.mau.fi/mautrix-meta/pkg/messagix/table"
)

const (
	missedHistoryMaxThreads = 10
	missedHistoryMaxPages   = 8
	missedHistoryTimeout    = 30 * time.Second
	missedHistorySyncGroup  = 1
)

// beginMissedHistory records, per thread, how far back a catch-up recovers, so
// messages Meta pushes for that range are not mistaken for already-seen ones
// by the session watermark.
func (slot *Slot) beginMissedHistory(threadKey, sinceMs int64) bool {
	slot.mu.Lock()
	defer slot.mu.Unlock()
	if slot.missedHistory == nil {
		slot.missedHistory = make(map[int64]int64)
	}
	if _, running := slot.missedHistory[threadKey]; running || len(slot.missedHistory) >= missedHistoryMaxThreads {
		return false
	}
	slot.missedHistory[threadKey] = sinceMs
	return true
}

func (slot *Slot) endMissedHistory(threadKey int64) {
	slot.mu.Lock()
	defer slot.mu.Unlock()
	delete(slot.missedHistory, threadKey)
}

// acceptanceFloor is the oldest timestamp worth relaying for a thread's
// upserted messages: the session watermark, or lower while that thread is
// recovering a gap.
func (slot *Slot) acceptanceFloor(threadKey, watermarkMs int64) int64 {
	slot.mu.Lock()
	defer slot.mu.Unlock()
	if floor, recovering := slot.missedHistory[threadKey]; recovering && floor < watermarkMs {
		return floor
	}
	return watermarkMs
}

// scheduleMissedHistory looks at a synced message range: when the whole range
// is newer than what was last relayed and Meta has older messages behind it,
// everything in between arrived while no event reached the bridge.
func (slot *Slot) scheduleMissedHistory(upsert *table.UpsertMessages, sinceMs int64) {
	rng := upsert.Range
	if rng == nil || sinceMs == 0 || !rng.HasMoreBefore || rng.MinMessageId == "" || rng.MinTimestampMs <= sinceMs {
		return
	}
	threadKey := rng.ThreadKey
	if !slot.beginMissedHistory(threadKey, sinceMs) {
		return
	}
	go func() {
		defer slot.endMissedHistory(threadKey)
		slot.fetchMissedHistory(threadKey, rng.MinTimestampMs, rng.MinMessageId, sinceMs)
	}()
}

func (slot *Slot) fetchMissedHistory(threadKey, oldestTimestampMs int64, oldestMessageID string, sinceMs int64) {
	client := slot.regularClient()
	if client == nil {
		return
	}
	var recovered []*table.WrappedMessage
	pages := 0
	stopReason := "reached_watermark"
	for pages < missedHistoryMaxPages && oldestTimestampMs > sinceMs {
		ctx, cancel := context.WithTimeout(slot.ctx, missedHistoryTimeout)
		response, err := client.ExecuteTasks(ctx, &socket.FetchMessagesTask{
			ThreadKey:            threadKey,
			Direction:            0,
			ReferenceTimestampMs: oldestTimestampMs,
			ReferenceMessageId:   oldestMessageID,
			SyncGroup:            missedHistorySyncGroup,
			Cursor:               client.GetCursor(missedHistorySyncGroup),
		})
		cancel()
		pages++
		if err != nil || response == nil {
			stopReason = "request_failed"
			slot.log.Warn().Str("event", "missed_history_failed").Int64("thread_key", threadKey).Err(err).Send()
			break
		}
		slot.directory.absorb(response)
		upserts, _ := response.WrapMessages()
		page := upserts[threadKey]
		if page == nil || page.Range == nil {
			stopReason = "no_range_in_response"
			break
		}
		recovered = append(recovered, page.Messages...)
		if !page.Range.HasMoreBefore || page.Range.MinTimestampMs >= oldestTimestampMs || page.Range.MinMessageId == "" {
			stopReason = "no_older_messages"
			break
		}
		oldestTimestampMs, oldestMessageID = page.Range.MinTimestampMs, page.Range.MinMessageId
	}
	sort.Slice(recovered, func(first, second int) bool { return recovered[first].TimestampMs < recovered[second].TimestampMs })
	slot.enqueueRegular(func() {
		relayed := 0
		for _, message := range recovered {
			if message.TimestampMs > sinceMs {
				slot.handleRegularMessage(message, true)
				relayed++
			}
		}
		slot.log.Info().Str("event", "missed_history_fetched").Int64("thread_key", threadKey).
			Int("pages", pages).Int("fetched", len(recovered)).Int("relayed", relayed).
			Int64("since_ms", sinceMs).Str("stopped", stopReason).Send()
	})
}
