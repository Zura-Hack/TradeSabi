# TradeSabi

Voice-note sales bookkeeping for Nigerian market traders.

A trader sends a voice note on WhatsApp — *"I sell three bag rice, forty-five thousand each, Chidi carry two thousand"* — and TradeSabi writes the books: sales, daily total, who owes what, and a receipt reference. No app, no forms, no typing.

## The problem

Millions of small traders in Nigeria keep their books in their head or a notebook. They cannot tell you today's sales, profit, or how much customers owe them. Existing bookkeeping apps assume literacy in forms, smartphone storage and data — the traders who need it most use WhatsApp.

## What it does

- Send a voice note in English or Pidgin, get a confirmed ledger entry back
- Daily total, all-time total, and a list of debtors on request
- Every entry gets a reference code the trader can quote to a customer
- Inventory and profit are derived from the ledger — no separate module to maintain

## How it works

```
WhatsApp voice note -> speech-to-text -> LLM extraction into a fixed schema
                    -> ledger (SQLite) -> reply with the confirmed entry
```

## Status

Built during [Zura Hack: Beta Edition](https://zura.com.ng) (7–20 Dec 2026), AI and agents track.

## Team

- Lawal Olayinka Awal
- AKINOLA SEGUN
