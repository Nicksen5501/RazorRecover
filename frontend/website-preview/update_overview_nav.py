from pathlib import Path

path = Path("/home/ubuntu/website-preview/client/src/pages/Home.tsx")
text = path.read_text()
old_start = '<nav className="ops-nav">'
start = text.index(old_start)
end = text.index('</nav>', start) + len('</nav>')
new_nav = '''<nav className="ops-nav"><a className={activeSection === "overview" ? "active" : ""} href="/app/overview"><span>01</span>Overview</a><a href="/app/payments"><span>02</span>Payments</a><a href="/app/revenue-cases"><span>03</span>Revenue Cases</a><a href="/app/customers"><span>04</span>Customers</a><a href="/app/recovery-queue"><span>05</span>Recovery Queue</a><a href="/app/intelligence"><span>06</span>Intelligence</a><a href="/app/analytics"><span>07</span>Analytics</a><a href="/app/copilot"><span>08</span>AI Copilot</a><a href="/app/audit-logs"><span>09</span>Audit Logs</a><a href="/app/webhooks"><span>10</span>Webhooks</a><a href="/app/integrations"><span>11</span>Integrations</a><a href="/app/settings"><span>12</span>Settings</a></nav>'''
path.write_text(text[:start] + new_nav + text[end:])
