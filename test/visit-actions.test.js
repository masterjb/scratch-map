import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

function loadActions() {
  const code = readFileSync(new URL('../public/js/visit-actions.js', import.meta.url), 'utf8');
  const context = { globalThis: {} };
  context.globalThis = context;
  vm.runInNewContext(
    `${code}
    globalThis.initialScratchPlan = initialScratchPlan;
    globalThis.visitTypeLabel = visitTypeLabel;
    globalThis.commentCountLabel = commentCountLabel;
    globalThis.visitFormFieldsHtml = visitFormFieldsHtml;
    globalThis.renderVisitRows = renderVisitRows;
    globalThis.escapeHtml = escapeHtml;
  `,
    context
  );
  return context;
}

test('the visit form defaults to Stay and counts comment characters', () => {
  const actions = loadActions();
  const html = actions.visitFormFieldsHtml();
  assert.match(html, /<option value="stay" selected>Stay<\/option>/);
  assert.match(html, /<option value="transit">Passing through<\/option>/);
  assert.match(html, /maxlength="200"/);
  assert.match(html, /id="visit-comment-count"/);
  assert.match(html, /for="visit-type"/);
  assert.match(html, /for="visit-comment"/);
  assert.match(html, /for="visit-start"/);
  assert.match(html, /for="visit-url"/);
  assert.match(html, /id="visit-type" class="visit-control"/);
  assert.match(html, /id="visit-comment" class="visit-control"/);
  assert.match(html, /aria-describedby="visit-comment-count"/);
  assert.match(html, /class="visit-fields"/);
  assert.doesNotMatch(html, /swal2-select/);
  assert.doesNotMatch(html, /-webkit-fill-available/);
  assert.equal(actions.commentCountLabel(''), '0/200');
  assert.equal(actions.commentCountLabel('hello'), '5/200');
  assert.equal(actions.visitTypeLabel('transit'), 'Passing through');
  assert.equal(actions.visitTypeLabel('stay'), 'Stay');
  assert.equal(actions.visitTypeLabel('nope'), 'Stay');

  const plan = actions.initialScratchPlan({
    year: '2019',
    start: '2019-07-01',
    end: '',
    url: '',
    type: 'transit',
    comment: 'Drove through'
  });
  assert.equal(plan.requests, 1);
  assert.equal(plan.body.type, 'transit');
  assert.equal(plan.body.comment, 'Drove through');
  assert.equal(actions.initialScratchPlan({}).body.type, 'stay');
});

test('visit controls share one box in the popup stylesheet', () => {
  const css = readFileSync(new URL('../public/css/visits.css', import.meta.url), 'utf8');
  const control = css.slice(
    css.indexOf('.visits-popup .visit-control {'),
    css.indexOf('.visits-popup select.visit-control')
  );
  assert.match(control, /box-sizing: border-box/);
  assert.match(control, /width: 100%/);
  assert.match(control, /height: 44px/);
  assert.match(control, /min-height: 44px/);
  assert.match(control, /padding: 0 12px/);
  assert.match(control, /border-radius: 4px/);
  assert.match(control, /font-size: 16px/);
  assert.match(control, /appearance: none/);
  assert.match(css, /\.visits-popup \.visit-fields \{[^}]*display: grid/);
  assert.match(css, /\.visits-popup \.visit-control:focus \{[^}]*outline: 2px solid/);
  assert.match(css, /select\.visit-control \{[^}]*padding-right: 40px/);
});

test('visit rows escape a comment and mark a drive-through', () => {
  const actions = loadActions();
  const html = actions.renderVisitRows([
    {
      id: 'a"b',
      year: '2019',
      start: '2019-07-01',
      end: '',
      url: '',
      type: 'transit',
      comment: '<img src=x onerror="alert(1)">'
    },
    {
      id: 'c',
      year: '2019',
      start: '',
      end: '',
      url: '',
      type: 'stay',
      comment: ''
    }
  ]);
  assert.match(html, /visit-type-transit/);
  assert.match(html, /Passing through/);
  assert.match(html, /visit-type-stay/);
  assert.match(html, />Stay</);
  assert.match(html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
  assert.doesNotMatch(html, /<img src=x onerror/);
  assert.match(html, /data-id="a&quot;b"/);
  assert.equal(actions.renderVisitRows([]), '<p class="visit-empty">No visits yet.</p>');
});
