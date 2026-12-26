#!/usr/bin/env python3
"""The nightly update check, on made-up projects:   python3 .github/upstream/test_check.py"""
import json, os, re, subprocess, sys, tempfile, unittest
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import check

quiet = lambda *a: None


def sh(d, *a):
    return subprocess.run(['git', '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'init.defaultBranch=main', *a], cwd=d, check=True, capture_output=True, text=True).stdout.strip()


def write(d, name, text):
    p = os.path.join(d, name); os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'w').write(text)


class Project:
    """A project with a few releases: 1.9, then 1.10 (one change in src, one in docs)."""
    def __init__(self, base):
        self.d = os.path.join(base, 'project'); os.makedirs(self.d); sh(self.d, 'init', '-q'); self.c = {}
        for name, file, text in (('first', 'src/a.c', 'one\ntwo\nthree\nfour\nfive\nsix\nseven\n'), ('docs only', 'docs/x.md', 'x'), ('Fix a crash <img src=x> @someone', 'src/a.c', 'one\ntwo\nthree\nFOUR\nfive\nsix\nseven\n')):
            write(self.d, file, text); sh(self.d, 'add', '-A'); sh(self.d, 'commit', '-q', '-m', name); self.c[name] = sh(self.d, 'rev-parse', 'HEAD')
        sh(self.d, 'tag', 'v1.9.0', self.c['first']); sh(self.d, 'tag', '-a', 'v1.10.0', '-m', 'r', 'HEAD'); sh(self.d, 'tag', 'v2.0.0-rc.1', 'HEAD')


class FakeGitHub:
    def __init__(self, issues=(), runs=None, jobs=None):
        self.issues, self.runs, self.jobs, self.said = list(issues), runs or {}, jobs or [], []

    def __call__(self, method, path, body=None):
        self.said.append((method, path, body))
        if method == 'GET' and path.startswith('/issues'): return self.issues
        if method == 'GET' and '/runs?' in path: return {'workflow_runs': self.runs.get(path.split('/')[3], [])}
        if method == 'GET' and '/jobs' in path: return {'jobs': self.jobs}
        if method == 'POST' and path == '/issues': return {'number': 77}


class Base(unittest.TestCase):
    def setUp(self):
        self.t = tempfile.TemporaryDirectory(); self.base = self.t.name; self.p = Project(self.base); self.root = os.path.join(self.base, 'app'); os.makedirs(self.root)
        self.entry = {'id': 'engine', 'name': 'engine', 'used_by': 'The app', 'git': 'file://' + self.p.d, 'tags': r'^v(\d+\.\d+\.\d+)$', 'have': {'file': 'compose.yml', 'regex': r'engine:(\S+)'}, 'news': 'https://example.org/{tag}'}

    def tearDown(self):
        self.t.cleanup()

    def have(self, v):
        write(self.root, 'compose.yml', f'image: engine:{v}\n')

    def look(self, **more):
        return check.look([{**self.entry, **more}], self.root, quiet)


class Look(Base):
    def test_numbers_are_compared_as_numbers(self):
        self.assertGreater(check.number('11.4.14'), check.number('11.4.9'))

    def test_a_newer_release(self):
        self.have('1.9.0'); r, = self.look()
        self.assertEqual((r['version'], r['tag'], r['have'], r['count'], r['news']), ('1.10.0', 'v1.10.0', '1.9.0', 2, 'https://example.org/v1.10.0'))
        self.assertEqual(r['commit'], self.p.c['Fix a crash <img src=x> @someone'], 'the commit, not the tag object')

    def test_the_newest_one_and_a_release_candidate(self):
        self.have('1.10.0'); self.assertEqual(self.look(), [])

    def test_a_pinned_commit(self):
        self.have(self.p.c['first'][:7]); r, = self.look(); self.assertEqual((r['version'], r['count']), ('1.10.0', 2))
        self.have(self.p.c['Fix a crash <img src=x> @someone']); self.assertEqual(self.look(), [], 'ours holds that release')

    def test_only_the_folders_that_count(self):
        self.have(self.p.c['first']); r, = self.look(paths=['src']); self.assertEqual(r['count'], 1)
        sh(self.p.d, 'tag', '-d', 'v1.10.0'); sh(self.p.d, 'tag', 'v1.10.0', self.p.c['docs only']); self.assertEqual(self.look(paths=['src']), [])

    def test_a_branch(self):
        self.have(self.p.c['first']); r, = self.look(tags=None, branch='main'); self.assertEqual((r['version'], r['count']), (self.p.c['Fix a crash <img src=x> @someone'][:7], 2))
        self.have(self.p.c['Fix a crash <img src=x> @someone']); self.assertEqual(self.look(tags=None, branch='main'), [])

    def test_what_cannot_be_read_is_said(self):
        self.have('1.9.0')
        for more, word in (({'git': 'file:///nowhere'}, 'ls-remote'), ({'tags': '^x(.*)$'}, 'matches'), ({'have': {'file': 'compose.yml', 'regex': 'nothing:(x)'}}, 'no longer says')):
            r, = self.look(**more); self.assertIn(word, r['error'])


class Fit(Base):
    def test_every_answer(self):
        src = os.path.join(self.base, 'src'); sh(self.base, 'clone', '-q', self.p.d, src); sh(src, 'checkout', '-q', self.p.c['first']); patches = []
        def patch(name, old, new):
            f = os.path.join(src, 'src/a.c'); s = open(f).read(); open(f, 'w').write(s.replace(old, new)); p = os.path.join(self.base, name + '.patch'); open(p, 'w').write(sh(src, 'diff') + '\n'); sh(src, 'checkout', '-q', '.'); patches.append(p)
        patch('top', 'one\n', 'ONE\n'); patch('same-line', 'four\n', 'vier\n'); patch('theirs-too', 'four\n', 'FOUR\n'); patch('bottom', 'seven\n', 'seven\neight\n')
        self.assertEqual(check.fit(src, patches[:1] + patches[3:]), ([('top', 'goes on as it is'), ('bottom', 'goes on as it is')], True))
        sh(src, 'checkout', '-q', '-f', self.p.c['Fix a crash <img src=x> @someone'])
        rows, ok = check.fit(src, patches); rows = dict(rows)
        self.assertFalse(ok); self.assertIn('needs rework in src/a.c', rows['same-line']); self.assertIn('in it already', rows['theirs-too']); self.assertIn('goes on', rows['bottom'])
        self.assertEqual(sh(src, 'status', '--short'), '', 'nothing half done is left behind')


class Report(Base):
    def setUp(self):
        super().setUp(); self.have('1.9.0'); self.found = self.look()
        self.mine = lambda v, who='github-actions[bot]': {'number': 5, 'user': {'login': who}, 'body': f'text <!-- upstream:engine:{v} -->'}

    def test_a_new_version_gets_one_issue_for_the_owner(self):
        gh = FakeGitHub(); check.report(self.found, [self.entry], gh, 'owner', lambda r: {'text': 'All 3 passed.'}, quiet)
        (m, p, b), = [x for x in gh.said if x[0] == 'POST']; self.assertEqual((p, b['assignees'], b['title']), ('/issues', ['owner'], 'engine 1.10.0 is out (The app)'))
        self.assertIn('All 3 passed.', b['body']); self.assertIn('<!-- upstream:engine:1.10.0 -->', b['body']); self.assertIn('2 changes', b['body'])

    def test_their_words_cannot_do_anything_in_ours(self):
        t = check.body(self.found[0]); self.assertNotRegex(t, r'(?<!\\)<img'); self.assertNotRegex(t, r'@someone'); self.assertIn('Fix a crash', t)

    def test_the_same_version_is_not_told_twice(self):
        gh = FakeGitHub([self.mine('1.10.0')]); check.report(self.found, [self.entry], gh, 'owner', say=quiet); self.assertEqual([x for x in gh.said if x[0] != 'GET'], [])

    def test_a_newer_one_rewrites_it(self):
        gh = FakeGitHub([self.mine('1.9.5')]); check.report(self.found, [self.entry], gh, 'owner', say=quiet)
        self.assertEqual([x[:2] for x in gh.said if x[0] != 'GET'], [('PATCH', '/issues/5'), ('POST', '/issues/5/comments')])

    def test_it_is_closed_when_the_app_uses_it(self):
        gh = FakeGitHub([self.mine('1.10.0')]); check.report([], [self.entry], gh, 'owner', say=quiet); self.assertIn(('PATCH', '/issues/5', {'state': 'closed'}), gh.said)

    def test_not_closed_only_because_the_check_failed(self):
        gh = FakeGitHub([self.mine('1.10.0')]); check.report([{'id': 'engine', 'name': 'engine', 'used_by': 'x', 'error': 'no answer'}], [self.entry], gh, 'owner', say=quiet)
        self.assertEqual([x for x in gh.said if x[0] != 'GET'], [])

    def test_somebody_elses_issue_with_our_mark_is_left_alone(self):
        gh = FakeGitHub([self.mine('1.10.0', 'stranger')]); check.report(self.found, [self.entry], gh, 'owner', say=quiet); self.assertEqual([x[:2] for x in gh.said if x[0] != 'GET'], [('POST', '/issues')])


class Trial(Base):
    def run_it(self, conclusion, jobs):
        origin = os.path.join(self.base, 'origin.git'); sh(self.base, 'init', '-q', '--bare', origin); self.have('1.9.0'); write(self.root, '.keep', ''); sh(self.root, 'init', '-q'); sh(self.root, 'add', '-A'); sh(self.root, 'commit', '-q', '-m', 'x'); sh(self.root, 'remote', 'add', 'origin', origin)
        e = {**self.entry, 'tests': ['test.yml'], 'edit': [{'file': 'compose.yml', 'regex': r'engine:(\S+)', 'to': '{version}'}]}; r = check.look([e], self.root, quiet)[0]; gh = FakeGitHub(jobs=jobs); real = gh.__call__
        class G(FakeGitHub):
            def __call__(s, m, p, b=None):
                if '/runs?' in p: s.runs = {'test.yml': [{'head_sha': 'other', 'status': 'completed'}, {'id': 9, 'head_sha': sh(self.root, 'rev-parse', 'HEAD'), 'status': 'completed', 'conclusion': conclusion, 'name': 'Test', 'html_url': 'https://x/9'}]}
                return super().__call__(m, p, b)
        g = G(jobs=jobs); out = os.path.join(self.base, 'out'); good = check.trial(r, [e], g, out, self.root, quiet, pause=0)
        self.assertEqual(sh(origin, 'show', 'upstream/engine-1.10.0:compose.yml'), 'image: engine:1.10.0'); self.assertIn(('POST', '/actions/workflows/test.yml/dispatches', {'ref': 'upstream/engine-1.10.0'}), g.said)
        return good, json.load(open(os.path.join(out, 'engine', 'result.json')))

    def test_passed(self):
        good, r = self.run_it('success', [{'name': 'a', 'conclusion': 'success'}, {'name': 'b', 'conclusion': 'success'}, {'name': 'c', 'conclusion': 'skipped'}]); self.assertTrue(good and r['ok']); self.assertIn('all 2 passed', r['text'])

    def test_failed(self):
        good, r = self.run_it('failure', [{'name': 'a', 'conclusion': 'success'}, {'name': 'Safari', 'conclusion': 'failure'}]); self.assertFalse(good or r['ok']); self.assertIn('1 of 2 failed (Safari)', r['text'])


@unittest.skipUnless(os.path.exists(os.path.join(check.HERE, 'watch.json')), 'no watch.json here')
class Watched(unittest.TestCase):
    """Every entry of watch.json still finds its place in this repository."""
    def test_every_entry(self):
        watch = json.load(open(os.path.join(check.HERE, 'watch.json'))); self.assertEqual(len({e['id'] for e in watch}), len(watch))
        for e in watch:
            with self.subTest(e['id']):
                check.pinned(e); self.assertTrue(e.get('git') or e.get('image'))
                for step in e.get('edit', []):
                    self.assertRegex(open(os.path.join(check.ROOT, step['file'])).read(), step['regex'])
                for w in e.get('tests', []):
                    self.assertIn('workflow_dispatch:', open(os.path.join(check.ROOT, '.github/workflows', w)).read())


if __name__ == '__main__':
    unittest.main()
