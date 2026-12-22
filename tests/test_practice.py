"""Offline onboarding uses real subprocesses and never enumerates live agents."""

import unittest
from unittest.mock import patch, Mock
from types import SimpleNamespace

import practice
import village


class PracticeTest(unittest.TestCase):
    def test_two_receipts_isolation_and_cleanup(self):
        with (
            patch("workers.Path.home", side_effect=AssertionError("Unexpected real home access")),
            practice.session() as api,
        ):
            self.assertEqual([r["name"] for r in api.roster()], ["Echo", "Tally"])
            ids = [r["id"] for r in api.roster()]
            text = "你好 🌱 <tag> & $(printf hello)"
            tickets = api.send(ids, text, from_browser=True)
            self.assertEqual([r["status"] for r in tickets], ["queued", "queued"])
            self.assertNotEqual(tickets[0]["receipt"], tickets[1]["receipt"])
            for ticket, expected in zip(tickets, (text, f"Characters: {len(text)}")):
                result = api.wait(ticket["id"], ticket["receipt"], 8)
                self.assertEqual(result["reply"], expected)
            self.assertEqual(api.wait(ids[1], tickets[0]["receipt"], 0)["status"], "unconfirmed")
        self.assertFalse(api.home.exists())

    def test_invalid_group_does_not_send(self):
        with practice.session() as api, patch("workers.send") as send:
            first = api.roster()[0]["id"]
            for ids, text in [
                ([first, "unknown"], "hello"),
                ([first, first], "hello"),
                ([], "hello"),
                ([first], "x" * 501),
                ([first], "a\nb"),
            ]:
                with self.assertRaises(ValueError):
                    api.send(ids, text, from_browser=True)
            send.assert_not_called()

    def test_practice_does_not_enable_live_actions(self):
        for live, send in [(True, False), (False, True), (True, True)]:
            args = SimpleNamespace(practice=True, live=live, send=send)
            with self.assertRaises(ValueError):
                village.serve(args, Mock())
        live_api = Mock()
        args = SimpleNamespace(practice=True, live=False, send=False)
        with patch("village._serve") as start:
            village.serve(args, live_api)
            self.assertIsInstance(start.call_args.args[1], practice.Practice)
        self.assertFalse(live_api.mock_calls)
