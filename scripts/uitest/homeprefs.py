"""Profile prefs for the home screen tests: two daily answer cards (Gemini and
Claude) and, when asked, a background mode with its folder and web addresses.

  python homeprefs.py                      -> stacked cards, standard background
  python homeprefs.py <background> <folder> -> side by side, background 3 (web) or 4 (folder)
"""
import json
import sys
import time

question = "summarise today's tech news in 100 words or less."
answered = int(time.time()) - 3600
home = {
    'summaries': f'08:00 gemini+claude, {question}',
    'summary_results': {
        f'08:00 gemini, {question}': {
            'time': answered, 'url': 'https://gemini.google.com/app/abc',
            'text': 'Gemini said\n\nAWS made a model available on-premises, a chat agent '
                    'reached more users, and two firms formed an enterprise AI venture.'},
        f'08:00 claude, {question}': {
            'time': answered, 'url': 'https://claude.ai/chat/abc',
            'text': "Today's tech news: chip makers report record orders, a browser ships "
                    'a new tab redesign, and EU regulators open a review of cloud contracts.\n'
                    # A citation chip as answers read before bento.patch kept it.
                    'bytebrief\n\nPatch Tuesday fixed a record number of flaws.'},
    },
}
if len(sys.argv) > 2:
    home.update(cards=1, background=int(sys.argv[1]), background_folder=sys.argv[2],
                background_urls='http://not-https.test:8765/red.png\nhttps://pics.test:8766/green.png')
print(json.dumps({'hydrogen': {'home': home}}))
