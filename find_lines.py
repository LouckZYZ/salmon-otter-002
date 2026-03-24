import sys
path = 'C:/Users/Luck/orchids-projects/salmon-otter/src/app/strategies/page.tsx'
with open(path, encoding='utf-8') as f:
    lines = f.readlines()
for i, l in enumerate(lines):
    if 'filteredBuiltin' in l or 'selectedStrategy' in l or 'strategyParams' in l or 'setSelectedStrategy' in l:
        print(str(i+1) + ': ' + l.rstrip())
