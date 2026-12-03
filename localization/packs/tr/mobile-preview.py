"""Create a separate index file with draft feedback validation for local preview."""
import json
import sys
from pathlib import Path

packs = Path(__file__).resolve().parent.parent
text = {}
for lang in ('tr', 'pl', 'ms', 'id'):
    source = json.loads((packs/lang/'mobile-validation.json').read_text())
    text[lang] = source['index.html']['#fbForm #fbDescription@validity.valueMissing']
script = """
<script>
(() => {
  const lang = new URL(location.href).searchParams.get('packPreview');
  const messages = MESSAGES;
  if (!Object.hasOwn(messages, lang)) return;
  const field = document.querySelector('#fbForm #fbDescription');
  if (!field) return;
  field.addEventListener('invalid', () => field.setCustomValidity(
    field.validity.valueMissing ? messages[lang] : ''
  ));
  field.addEventListener('input', () => field.setCustomValidity(''));
})();
</script>
""".replace('MESSAGES',json.dumps(text))
source = Path(sys.argv[1]).read_text()
assert 'id="localPreviewCopy"' in source and source.count('</body>') == 1
with Path(sys.argv[2]).open('x') as output:
    output.write(source.replace('</body>', script + '</body>'))
