#!/usr/bin/env python3
"""Build data/editorials.json: per-problem hints, approach notes and the
verified Python reference solution (from the problem's Python starter code).

Usage:
  python tools/build_editorials.py
  python tools/build_editorials.py --check
"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHECK = '--check' in sys.argv

with open(os.path.join(ROOT, 'data', 'problems.json'), encoding='utf-8') as f:
    PROBLEMS = json.load(f)

TOPIC_GUIDE = {
    'Basics': (
        'Print exactly what the task asks for, matching spacing and capitalization.',
        'Write the smallest program that handles the required input and output.'
    ),
    'Math': (
        'Translate the math rule directly into code, and watch for division or modulo edge cases.',
        'Use integer arithmetic where possible and check zero, negative values and single-digit inputs.'
    ),
    'Strings': (
        'Walk through the characters, or compare from both ends when the task is about palindromes or reversals.',
        'Remember that strings are indexed from 0 and Python slices are exclusive at the end.'
    ),
    'Loops': (
        'Use a loop over the required range or over the input values instead of repeating code by hand.',
        'Check that the loop bounds include or exclude the endpoints the task asks for.'
    ),
    'Arrays': (
        'Scan the array while keeping only the running state the task needs (sum, count, best value or index).',
        'Decide whether the array should be changed in place or read into a new list first.'
    ),
    'Sorting': (
        'Sorting first often makes comparison, grouping or pairing much simpler.',
        'Watch out for duplicate values when the task asks for unique items or positions.'
    ),
    'Searching': (
        'Use linear search when the data is unsorted; use binary search only when the array is sorted.',
        'Return the position the task asks for and handle the not-found case explicitly.'
    ),
    'Hash Maps': (
        'Store values you have already seen in a dictionary or set so each lookup is fast.',
        'For pair sums, check whether the complement is already in the map before adding the current value.'
    ),
    'Stacks': (
        'Use a stack to remember unmatched openings and pop when the matching closer arrives.',
        'At the end, the stack must be empty for the sequence to be balanced.'
    ),
    'Stack': (
        'Use a stack to remember unmatched openings and pop when the matching closer arrives.',
        'At the end, the stack must be empty for the sequence to be balanced.'
    ),
    'DP': (
        'Define the state for the first i items and write the transition from smaller states.',
        'Store results in a list or memo map so each subproblem is computed once.'
    ),
    'Bit Manipulation': (
        'Use bitwise AND, OR, XOR and shifts to inspect or change individual bits.',
        'Check the lowest bit with n & 1 and shift with n >> 1 or n // 2.'
    ),
    'Recursion': (
        'Write the base case first, then make the recursive call on a strictly smaller input.',
        'Make sure every path reaches the base case so the recursion terminates.'
    ),
    'Two Pointers': (
        'Place one pointer at each end and move the pointer that helps satisfy the condition.',
        'Be careful with the loop condition and with overlapping or equal characters.'
    ),
    'Sieve': (
        'Build a Boolean table of primes and mark multiples of each prime as not prime.',
        'Start marking at i * i and stop once i * i exceeds the limit.'
    ),
    'Sliding Window': (
        'Maintain the sum or state for the current window and update it when the window slides.',
        'A fixed-size window adds the new element and removes the element that left the window.'
    ),
    'Binary Search': (
        'Keep low and high bounds and halve the range on each step.',
        'Be careful with the rotated-array case: one half is always sorted.'
    ),
    'Prefix Sums': (
        'Keep a running sum as you scan left to right and store or print it at each step.',
        'Prefix sums let you answer range-sum questions with a subtraction.'
    ),
    'Rotation': (
        'Use slicing with the rotation amount modulo the length, or reverse the pieces.',
        'Reduce k modulo the string or array length before rotating.'
    ),
}

GENERIC_HINT = (
    'Read the statement twice, identify the exact input and output, then test your plan on the sample by hand.'
)
EDGE_HINT = (
    'Before submitting, test edge cases: empty or single-element input, zero or negative values, duplicates, and the largest allowed input.'
)


def clean_format(value):
    return ' '.join(str(value or '').split())


def build_entry(p):
    topics = p.get('topics') or []
    hints = []
    hints.append(
        'Input reminder: %s Output reminder: %s' % (
            clean_format(p.get('inputFormat')), clean_format(p.get('outputFormat'))
        )
    )
    seen_hints = {hints[0]}
    for topic in topics:
        guide = TOPIC_GUIDE.get(topic)
        if guide and guide[0] not in seen_hints:
            hints.append(guide[0])
            seen_hints.add(guide[0])
        if len(hints) >= 3:
            break
    if len(hints) < 2:
        hints.append(GENERIC_HINT)
    if len(hints) < 3:
        heard = set(hints)
        for topic in topics:
            guide = TOPIC_GUIDE.get(topic)
            if guide and guide[1] not in heard:
                hints.append(guide[1])
                heard.add(guide[1])
                break
    if len(hints) < 3:
        hints.append(EDGE_HINT)

    approach_parts = []
    for topic in topics:
        guide = TOPIC_GUIDE.get(topic)
        if guide and guide[0] not in approach_parts:
            approach_parts.append(guide[0])
    approach = 'The task: %s %s' % (
        clean_format(p.get('statement')),
        ' '.join(approach_parts) if approach_parts else 'Break the task into input, processing and output steps.'
    )
    steps = [
        'Read the input as described: %s' % clean_format(p.get('inputFormat')),
        approach_parts[0] if approach_parts else 'Apply the core idea from the statement to the input.',
        'Print the result exactly as required: %s' % clean_format(p.get('outputFormat')),
    ]
    solution = (p.get('starterCode') or {}).get('python') or ''
    return {
        'id': p['id'],
        'hints': hints[:3],
        'approach': approach,
        'steps': steps,
        'solutionLanguage': 'python',
        'solution': solution,
        'videoUrl': ''
    }


def build():
    data = {p['id']: build_entry(p) for p in PROBLEMS}
    text = json.dumps(data, indent=2, ensure_ascii=False) + '\n'
    path = os.path.join(ROOT, 'data', 'editorials.json')
    if CHECK:
        if not os.path.exists(path):
            raise SystemExit('STALE (missing): data/editorials.json - run tools/build_editorials.py')
        with open(path, encoding='utf-8') as f:
            if f.read() != text:
                raise SystemExit('STALE: data/editorials.json - run tools/build_editorials.py')
        print('build_editorials: data/editorials.json is up to date (%d problems)' % len(data))
        return
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)
    print('build_editorials: wrote data/editorials.json (%d problems)' % len(data))


if __name__ == '__main__':
    build()
