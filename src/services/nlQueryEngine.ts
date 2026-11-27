import { AIResponse, ColumnMetadata } from '../types';

interface ValueMatch {
  column: string;
  exactValue: string;
  negated: boolean;
  startIndex: number;
  endIndex: number;
}

type AggFunc = 'SUM' | 'AVG' | 'COUNT' | 'MIN' | 'MAX';

export class NLQueryEngine {
  private static tableName = 'uploaded_data';

  static async generateSQL(
    prompt: string,
    columns: ColumnMetadata[],
    rows: any[]
  ): Promise<AIResponse> {
    const rawPrompt = (prompt || '').trim();
    if (!rawPrompt) {
      return {
        sql: '',
        explanation: '',
        isAmbiguous: true,
        clarificationMessage: 'Please enter a question about your dataset.'
      };
    }

    // Direct read-only SQL passthrough if user writes SQL directly
    if (/^\s*select\s+/i.test(rawPrompt)) {
      let safeSql = rawPrompt.replace(/;\s*$/, '');
      if (!new RegExp(`\\b${this.tableName}\\b`, 'i').test(safeSql)) {
        safeSql = safeSql.replace(/FROM\s+([a-zA-Z0-9_`"]+)/i, `FROM ${this.tableName}`);
      }
      return {
        sql: safeSql,
        explanation: 'Executed custom read-only SQL query locally.',
        isAmbiguous: false
      };
    }

    const lower = rawPrompt.toLowerCase();
    const numericCols = columns.filter(c => c.type === 'number');
    const nonIdNumericCols = numericCols.filter(c => !/^(id|row|line|index|no\.?)$/i.test(c.name.trim()));
    const primaryNumericCol = nonIdNumericCols[0] || numericCols[0] || null;
    const stringCols = columns.filter(c => c.type === 'string');

    // 1. Check for Summary / Overview intent
    if (/\b(summarize|summary|overview|describe|stats|statistics|profile)\b/i.test(lower) && !/\bby\b/i.test(lower)) {
      return this.buildSummaryQuery(columns, numericCols, nonIdNumericCols);
    }

    // 2. Extract WHERE conditions (numeric, explicit string, search, and inferred values)
    const whereClauses: string[] = [];
    const consumedColumnsInWhere = new Set<string>();

    // 2a. Numeric range: "<col> between X and Y"
    const betweenRegex = /([a-z0-9_\s`]+?)?\bbetween\s+(-?\d+(?:\.\d+)?)\s+and\s+(-?\d+(?:\.\d+)?)/gi;
    let betweenMatch: RegExpExecArray | null;
    while ((betweenMatch = betweenRegex.exec(rawPrompt)) !== null) {
      const colPhrase = (betweenMatch[1] || '').trim();
      const col = this.matchColumn(colPhrase, numericCols) || primaryNumericCol;
      if (col) {
        whereClauses.push(`\`${col.name}\` BETWEEN ${betweenMatch[2]} AND ${betweenMatch[3]}`);
        consumedColumnsInWhere.add(col.name);
      }
    }

    // 2b. Numeric comparisons: "<col> > 100", "sales greater than 1000", "above 500"
    const numCompPatterns: Array<{ regex: RegExp; op: string }> = [
      { regex: /([a-z0-9_\s`]+?)?\s*(?:>=|at least|greater than or equal to|no less than)\s+(-?\d+(?:\.\d+)?)/gi, op: '>=' },
      { regex: /([a-z0-9_\s`]+?)?\s*(?:<=|at most|less than or equal to|no more than)\s+(-?\d+(?:\.\d+)?)/gi, op: '<=' },
      { regex: /([a-z0-9_\s`]+?)?\s*(?:!=|<>|not equal to)\s+(-?\d+(?:\.\d+)?)/gi, op: '!=' },
      { regex: /([a-z0-9_\s`]+?)?\s*(?:>|greater than|more than|above|over|higher than|exceeding)\s+(-?\d+(?:\.\d+)?)/gi, op: '>' },
      { regex: /([a-z0-9_\s`]+?)?\s*(?:<|less than|fewer than|below|under|lower than)\s+(-?\d+(?:\.\d+)?)/gi, op: '<' },
      { regex: /([a-z0-9_\s`]+?)\s*(?:=|equals|equal to|is)\s+(-?\d+(?:\.\d+)?)/gi, op: '=' }
    ];

    const matchedSpanStarts = new Set<number>();
    for (const { regex, op } of numCompPatterns) {
      let m: RegExpExecArray | null;
      while ((m = regex.exec(rawPrompt)) !== null) {
        if (matchedSpanStarts.has(m.index)) continue;
        const leftText = (m[1] || '').trim();
        // Avoid matching "top 5", "limit 5", "first 5" as comparisons
        if (/\b(top|first|last|bottom|limit)\s*$/i.test(leftText)) continue;

        const col = this.matchColumnFromTail(leftText, numericCols) || (op !== '=' ? primaryNumericCol : null);
        if (col) {
          matchedSpanStarts.add(m.index);
          whereClauses.push(`\`${col.name}\` ${op} ${m[2]}`);
          consumedColumnsInWhere.add(col.name);
        }
      }
    }

    // 2c. Explicit "contains / search / find / mention" text search
    const searchMatch = rawPrompt.match(
      /(?:([a-z0-9_\s`]+?)\s+(?:contains|containing|includes|including|like|matching)|(?:contains|containing|search(?:\s+for)?|find(?:\s+rows)?(?:\s+with)?|mentioning|mentions|about))\s+["']?([^"']+?)["']?(?=\s+(?:and|or|order|sort|limit|top|group|by)\b|$)/i
    );
    if (searchMatch) {
      const targetCol = searchMatch[1] ? this.matchColumnFromTail(searchMatch[1], columns) : null;
      const keyword = searchMatch[2].trim().replace(/'/g, "''");
      if (keyword) {
        if (targetCol) {
          whereClauses.push(`\`${targetCol.name}\` LIKE '%${keyword}%'`);
          consumedColumnsInWhere.add(targetCol.name);
        } else if (stringCols.length > 0) {
          const contentCol = stringCols.find(c => /^(content|text|description|body|notes?)$/i.test(c.name));
          if (contentCol) {
            whereClauses.push(`\`${contentCol.name}\` LIKE '%${keyword}%'`);
            consumedColumnsInWhere.add(contentCol.name);
          } else {
            const orParts = stringCols.slice(0, 5).map(c => `\`${c.name}\` LIKE '%${keyword}%'`);
            whereClauses.push(`(${orParts.join(' OR ')})`);
          }
        }
      }
    }

    // 2d. Explicit "<col> is/equals/= <value>"
    const eqStringRegex = /([a-z0-9_\s`]+?)\s+(?:is|equals|equal to|=)\s+["']?([a-zA-Z0-9\s._-]+?)["']?(?=\s+(?:and|or|order|sort|limit|top|group|by)\b|$)/gi;
    let eqMatch: RegExpExecArray | null;
    while ((eqMatch = eqStringRegex.exec(rawPrompt)) !== null) {
      const col = this.matchColumnFromTail(eqMatch[1], columns);
      const val = eqMatch[2].trim();
      if (col && val && !/^\d+(\.\d+)?$/.test(val) && !consumedColumnsInWhere.has(col.name)) {
        const escaped = val.replace(/'/g, "''");
        if (col.type === 'boolean') {
          if (val.toLowerCase() === 'true' || val.toLowerCase() === 'false') {
            whereClauses.push(`\`${col.name}\` = ${val.toLowerCase()}`);
          }
        } else {
          // Try matching exact dataset casing if available
          const exact = this.findExactValueInColumn(col.name, val, rows);
          whereClauses.push(`\`${col.name}\` = '${(exact ?? escaped).replace(/'/g, "''")}'`);
        }
        consumedColumnsInWhere.add(col.name);
      }
    }

    // 2e. Implicit known dataset values (e.g. "show electronics in north")
    const valueMatches = this.findDatasetValueMatches(rawPrompt, stringCols, rows);
    for (const vm of valueMatches) {
      if (consumedColumnsInWhere.has(vm.column)) continue;
      const op = vm.negated ? '!=' : '=';
      const escaped = vm.exactValue.replace(/'/g, "''");
      whereClauses.push(`\`${vm.column}\` ${op} '${escaped}'`);
      consumedColumnsInWhere.add(vm.column);
    }

    const whereSQL = whereClauses.length > 0 ? ` WHERE ${whereClauses.join(' AND ')}` : '';

    // 3. Extract LIMIT / TOP N / BOTTOM N
    let limitCount: number | null = null;
    let orderDirection: 'ASC' | 'DESC' | null = null;

    const topMatch = lower.match(/\b(?:top|first|limit)\s+(\d+)\b/) || lower.match(/\b(\d+)\s+(?:highest|largest|biggest|top|most)\b/);
    const bottomMatch = lower.match(/\b(?:bottom|last|lowest|smallest)\s+(\d+)\b/) || lower.match(/\b(\d+)\s+(?:lowest|smallest|cheapest|least)\b/);

    if (topMatch) {
      limitCount = Math.min(parseInt(topMatch[1], 10), 1000);
      if (/\b(?:top|highest|largest|biggest|most)\b/.test(topMatch[0]) && !/\b(?:records|rows|entries|items)\b/.test(lower)) {
        orderDirection = 'DESC';
      }
    } else if (bottomMatch) {
      limitCount = Math.min(parseInt(bottomMatch[1], 10), 1000);
      orderDirection = 'ASC';
    }

    if (!orderDirection) {
      if (/\b(?:highest|largest|biggest|most expensive|descending|desc)\b/.test(lower)) {
        orderDirection = 'DESC';
      } else if (/\b(?:lowest|smallest|cheapest|least|ascending|asc)\b/.test(lower)) {
        orderDirection = 'ASC';
      }
    }

    // 4. Extract GROUP BY ("by <col>", "per <col>", "for each <col>")
    const groupCols: ColumnMetadata[] = [];
    const hasExplicitAggWords = /\b(sum|total|average|avg|mean|count|how many|number of|min|minimum|max|maximum|breakdown|distribution|frequency)\b/i.test(lower);
    const groupPhraseMatch = rawPrompt.match(/\b(?:grouped\s+by|group\s+by|for\s+each|per|across|by)\s+([a-z0-9_\s,`]+?)(?=\s+(?:where|with|above|below|over|under|greater|less|order|sort|limit|top|bottom)\b|$)/i);
    let implicitSortColFromBy: ColumnMetadata | null = null;
    if (groupPhraseMatch && !/\b(?:order\s+by|sort\s+by|sorted\s+by|ordered\s+by|ranked\s+by)\b/i.test(rawPrompt.slice(Math.max(0, (groupPhraseMatch.index || 0) - 10), (groupPhraseMatch.index || 0) + 10))) {
      const parts = groupPhraseMatch[1].split(/\s*(?:,|and)\s*/i);
      for (const p of parts) {
        const col = this.matchColumn(p.trim(), columns);
        if (col && !groupCols.some(g => g.name === col.name)) {
          // If query is "top 5 ... by <numericCol>" without aggregation words, sort by that numeric column instead of grouping
          if (limitCount && !hasExplicitAggWords && col.type === 'number' && parts.length === 1) {
            implicitSortColFromBy = col;
          } else {
            groupCols.push(col);
          }
        }
      }
    }

    // 5. Extract Explicit DISTINCT / UNIQUE
    if (/\b(unique|distinct|different)\b/i.test(lower) && groupCols.length === 0) {
      const mentionedCols = this.findMentionedColumns(rawPrompt, columns);
      const targetCol = mentionedCols[0] || stringCols[0] || columns[0];
      if (targetCol) {
        const sql = `SELECT DISTINCT \`${targetCol.name}\` FROM ${this.tableName}${whereSQL}${limitCount ? ` LIMIT ${limitCount}` : ''}`;
        return {
          sql,
          explanation: `Listed distinct values in "${targetCol.name}"${whereClauses.length ? ' matching your filter' : ''}.`,
          isAmbiguous: false
        };
      }
    }

    // 6. Detect Aggregation Functions
    const detectedAggs: AggFunc[] = [];
    const isCountPhrase = /\b(count|how many|number of|total entries|total rows|total records|entry count|row count|record count|breakdown|distribution|frequency)\b/i.test(lower);
    if (isCountPhrase) detectedAggs.push('COUNT');
    if (/\b(sum|total|combined|overall)\b/i.test(lower) && !/\b(total entries|total rows|total records|total count)\b/i.test(lower)) {
      // Only treat "total" as SUM if there is a numeric column and it's not strictly "total entries"
      if (primaryNumericCol || /\bsum\b/i.test(lower)) {
        detectedAggs.push('SUM');
      } else if (!isCountPhrase) {
        detectedAggs.push('COUNT');
      }
    }
    if (/\b(average|avg|mean)\b/i.test(lower)) detectedAggs.push('AVG');
    if (/\b(min|minimum)\b/i.test(lower) || (/\b(lowest|smallest|cheapest)\b/i.test(lower) && !limitCount && !/\b(which|what|show|list|row|record|item|product)\b/i.test(lower))) {
      detectedAggs.push('MIN');
    }
    if (/\b(max|maximum)\b/i.test(lower) || (/\b(highest|largest|biggest|most expensive)\b/i.test(lower) && !limitCount && !/\b(which|what|show|list|row|record|item|product)\b/i.test(lower))) {
      detectedAggs.push('MAX');
    }

    // Deduplicate aggregations
    const uniqueAggs = Array.from(new Set(detectedAggs));

    // Determine target numeric column for aggregations
    const mentionedCols = this.findMentionedColumns(rawPrompt, columns);
    const mentionedNumericCols = mentionedCols.filter(c => c.type === 'number' && !groupCols.some(g => g.name === c.name));
    const aggTargetCols = mentionedNumericCols.length > 0
      ? mentionedNumericCols
      : (primaryNumericCol ? [primaryNumericCol] : []);

    // 7. Build GROUP BY Query
    if (groupCols.length > 0) {
      const groupSelect = groupCols.map(c => `\`${c.name}\``).join(', ');
      const groupByClause = groupCols.map(c => `\`${c.name}\``).join(', ');
      const aggExpressions: string[] = [];

      const effectiveAggs: AggFunc[] = uniqueAggs.length > 0
        ? uniqueAggs
        : (aggTargetCols.length > 0 && !/\b(count|how many|number of|breakdown|distribution)\b/i.test(lower) ? ['SUM'] : ['COUNT']);

      let primaryOrderAlias = '';
      for (const agg of effectiveAggs) {
        if (agg === 'COUNT') {
          const alias = 'Record_Count';
          aggExpressions.push(`COUNT(*) AS ${alias}`);
          if (!primaryOrderAlias) primaryOrderAlias = alias;
        } else if (aggTargetCols.length > 0) {
          for (const col of aggTargetCols.slice(0, 2)) {
            const safeAlias = `${agg}_${this.toSqlAlias(col.name)}`;
            aggExpressions.push(`${agg}(\`${col.name}\`) AS ${safeAlias}`);
            if (!primaryOrderAlias) primaryOrderAlias = safeAlias;
          }
        } else {
          const alias = 'Record_Count';
          if (!aggExpressions.some(e => e.includes(alias))) {
            aggExpressions.push(`COUNT(*) AS ${alias}`);
            if (!primaryOrderAlias) primaryOrderAlias = alias;
          }
        }
      }

      const orderDir = orderDirection || 'DESC';
      const orderClause = primaryOrderAlias ? ` ORDER BY ${primaryOrderAlias} ${orderDir}` : '';
      const limitClause = limitCount ? ` LIMIT ${limitCount}` : '';

      const sql = `SELECT ${groupSelect}, ${aggExpressions.join(', ')} FROM ${this.tableName}${whereSQL} GROUP BY ${groupByClause}${orderClause}${limitClause}`;
      return {
        sql,
        explanation: `Grouped results by ${groupCols.map(c => `"${c.name}"`).join(', ')} calculating ${effectiveAggs.join(', ')}${whereClauses.length ? ' with filters applied' : ''}.`,
        isAmbiguous: false
      };
    }

    // 8. Build Non-Grouped Aggregate Query (e.g., "total sales", "average price", "count rows")
    if (uniqueAggs.length > 0) {
      const aggExpressions: string[] = [];
      for (const agg of uniqueAggs) {
        if (agg === 'COUNT') {
          aggExpressions.push('COUNT(*) AS Total_Count');
        } else if (aggTargetCols.length > 0) {
          for (const col of aggTargetCols.slice(0, 2)) {
            const safeAlias = `${agg}_${this.toSqlAlias(col.name)}`;
            aggExpressions.push(`${agg}(\`${col.name}\`) AS ${safeAlias}`);
          }
        } else {
          if (!aggExpressions.some(e => e.includes('Total_Count'))) {
            aggExpressions.push('COUNT(*) AS Total_Count');
          }
        }
      }

      const sql = `SELECT ${aggExpressions.join(', ')} FROM ${this.tableName}${whereSQL}`;
      return {
        sql,
        explanation: `Computed ${uniqueAggs.join(', ')}${aggTargetCols.length && uniqueAggs.some(a => a !== 'COUNT') ? ` on "${aggTargetCols[0].name}"` : ''}${whereClauses.length ? ' matching your filter' : ''}.`,
        isAmbiguous: false
      };
    }

    // 9. Build Row-Level Query (SELECT columns / WHERE / ORDER BY / LIMIT)
    let orderByCol: ColumnMetadata | null = implicitSortColFromBy;
    const sortMatch = rawPrompt.match(/\b(?:sort|sorted|order|ordered)\s+by\s+([a-z0-9_\s`]+?)(?:\s+(asc|ascending|desc|descending))?(?=\s+(?:limit|top)\b|$)/i);
    if (sortMatch) {
      orderByCol = this.matchColumn(sortMatch[1], columns);
      if (sortMatch[2]) {
        orderDirection = sortMatch[2].toLowerCase().startsWith('asc') ? 'ASC' : 'DESC';
      } else if (!orderDirection) {
        orderDirection = 'ASC';
      }
    } else if (orderByCol && !orderDirection) {
      orderDirection = 'DESC';
    } else if (!orderByCol && orderDirection) {
      orderByCol = mentionedNumericCols[0] || primaryNumericCol || columns[0] || null;
    }

    // Column projection if user asked for specific columns (and not "all" / "records" / "rows")
    let selectColsSQL = '*';
    if (
      mentionedCols.length > 0 &&
      !/\b(all|everything|records|rows|entries|table|data)\b/i.test(lower) &&
      /\b(show|list|get|display|select|give me|what are)\b/i.test(lower)
    ) {
      const colsToSelect = Array.from(new Set([
        ...mentionedCols.map(c => c.name),
        ...(orderByCol ? [orderByCol.name] : [])
      ]));
      selectColsSQL = colsToSelect.map(name => `\`${name}\``).join(', ');
    }

    const orderSQL = orderByCol && orderDirection ? ` ORDER BY \`${orderByCol.name}\` ${orderDirection}` : '';
    const limitSQL = limitCount ? ` LIMIT ${limitCount}` : '';

    // Check if anything meaningful was extracted
    const hasIntent =
      whereClauses.length > 0 ||
      orderSQL.length > 0 ||
      limitSQL.length > 0 ||
      selectColsSQL !== '*' ||
      /\b(show|list|all|rows|records|data|everything|display|view|get)\b/i.test(lower);

    if (hasIntent) {
      const sql = `SELECT ${selectColsSQL} FROM ${this.tableName}${whereSQL}${orderSQL}${limitSQL}`;
      const descParts: string[] = [];
      if (limitCount) descParts.push(`top ${limitCount} records`);
      else descParts.push('matching records');
      if (whereClauses.length) descParts.push('with applied filters');
      if (orderByCol && orderDirection) descParts.push(`sorted by "${orderByCol.name}" (${orderDirection})`);

      return {
        sql,
        explanation: `Retrieved ${descParts.join(' ')}.`,
        isAmbiguous: false
      };
    }

    // 10. Keyword fallback search when a query term actually appears in text columns
    const stopWords = new Set([
      'what', 'which', 'where', 'when', 'who', 'how', 'the', 'a', 'an', 'is', 'are', 'was',
      'were', 'in', 'on', 'at', 'for', 'of', 'to', 'from', 'with', 'and', 'or', 'me', 'my',
      'can', 'you', 'please', 'tell', 'find', 'give', 'about', 'data', 'file', 'document',
      'hello', 'hey', 'help', 'thanks', 'thank'
    ]);
    const meaningfulTerms = lower
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(t => t.length >= 3 && !stopWords.has(t));

    if (meaningfulTerms.length > 0 && stringCols.length > 0) {
      const targetSearchCol = stringCols.find(c => /^(content|text|description|body)$/i.test(c.name));
      const searchCols = targetSearchCol ? [targetSearchCol] : stringCols.slice(0, 4);
      const matchedTerm = meaningfulTerms.find(term =>
        rows.slice(0, 1000).some(r =>
          searchCols.some(c => String(r[c.name] ?? '').toLowerCase().includes(term))
        )
      );

      if (matchedTerm) {
        const escapedTerm = matchedTerm.replace(/'/g, "''");
        const likeCondition = searchCols.map(c => `\`${c.name}\` LIKE '%${escapedTerm}%'`).join(' OR ');

        return {
          sql: `SELECT * FROM ${this.tableName} WHERE (${likeCondition}) LIMIT 50`,
          explanation: `Filtered rows matching "${matchedTerm}".`,
          isAmbiguous: false
        };
      }
    }

    // 11. Unrecognized query -> return clear rule-based guidance
    const colSample = columns.slice(0, 4).map(c => c.name).join(', ');
    const exampleGroup = stringCols[0]?.name;
    const exampleNum = primaryNumericCol?.name;
    const sampleHint = exampleGroup && exampleNum
      ? `Try "Total ${exampleNum} by ${exampleGroup}", "Top 5 records", or "Average ${exampleNum}".`
      : `Try "Summarize data", "List top 5 records", or "Search <keyword>".`;

    return {
      sql: '',
      explanation: '',
      isAmbiguous: true,
      clarificationMessage: `Available columns: ${colSample}. ${sampleHint}`
    };
  }

  private static buildSummaryQuery(
    columns: ColumnMetadata[],
    numericCols: ColumnMetadata[],
    nonIdNumericCols: ColumnMetadata[]
  ): AIResponse {
    const metrics = ['COUNT(*) AS Total_Rows'];
    const targetNums = (nonIdNumericCols.length > 0 ? nonIdNumericCols : numericCols).slice(0, 2);

    for (const col of targetNums) {
      const alias = this.toSqlAlias(col.name);
      metrics.push(`SUM(\`${col.name}\`) AS Total_${alias}`);
      metrics.push(`AVG(\`${col.name}\`) AS Avg_${alias}`);
      metrics.push(`MIN(\`${col.name}\`) AS Min_${alias}`);
      metrics.push(`MAX(\`${col.name}\`) AS Max_${alias}`);
    }

    if (targetNums.length === 0 && columns.length > 0) {
      const firstCol = columns[0];
      metrics.push(`COUNT(DISTINCT \`${firstCol.name}\`) AS Unique_${this.toSqlAlias(firstCol.name)}`);
    }

    return {
      sql: `SELECT ${metrics.join(', ')} FROM ${this.tableName}`,
      explanation: targetNums.length > 0
        ? `Generated dataset summary across ${targetNums.map(c => `"${c.name}"`).join(', ')}.`
        : 'Generated row and distinct-value summary for this document.',
      isAmbiguous: false
    };
  }

  private static normalize(str: string): string {
    return str.toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  private static singularize(word: string): string {
    if (word.endsWith('ies') && word.length > 4) return word.slice(0, -3) + 'y';
    if (word.endsWith('es') && word.length > 3) return word.slice(0, -2);
    if (word.endsWith('s') && !word.endsWith('ss') && word.length > 3) return word.slice(0, -1);
    return word;
  }

  private static matchColumn(phrase: string, columns: ColumnMetadata[]): ColumnMetadata | null {
    const clean = (phrase || '').replace(/`/g, '').trim();
    if (!clean) return null;

    const normPhrase = this.normalize(clean);
    const singPhrase = this.singularize(normPhrase);

    // 1. Exact or normalized match
    for (const col of columns) {
      const normCol = this.normalize(col.name);
      if (normCol === normPhrase || normCol === singPhrase || this.singularize(normCol) === singPhrase) {
        return col;
      }
    }

    // 2. Word boundary inclusion (longest match first)
    const sorted = [...columns].sort((a, b) => b.name.length - a.name.length);
    for (const col of sorted) {
      const normCol = this.normalize(col.name);
      if (normCol.length >= 3 && (normPhrase.includes(normCol) || normCol.includes(normPhrase))) {
        return col;
      }
    }

    return null;
  }

  private static matchColumnFromTail(text: string, columns: ColumnMetadata[]): ColumnMetadata | null {
    const tokens = (text || '').replace(/`/g, '').trim().split(/\s+/).filter(Boolean);
    for (let len = Math.min(4, tokens.length); len >= 1; len--) {
      const candidate = tokens.slice(-len).join(' ');
      const matched = this.matchColumn(candidate, columns);
      if (matched) return matched;
    }
    return null;
  }

  private static findMentionedColumns(prompt: string, columns: ColumnMetadata[]): ColumnMetadata[] {
    const lower = prompt.toLowerCase();
    const tokens = lower.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
    const found: ColumnMetadata[] = [];

    const sorted = [...columns].sort((a, b) => b.name.length - a.name.length);
    for (const col of sorted) {
      const colLower = col.name.toLowerCase();
      const escaped = colLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${escaped}\\b`, 'i').test(lower)) {
        found.push(col);
        continue;
      }

      const normCol = this.normalize(col.name);
      const singCol = this.singularize(normCol);
      for (const tok of tokens) {
        const singTok = this.singularize(tok);
        if (tok === normCol || singTok === singCol || (singCol.length >= 4 && singTok === singCol)) {
          found.push(col);
          break;
        }
      }
    }

    return found;
  }

  private static findExactValueInColumn(colName: string, searchVal: string, rows: any[]): string | null {
    const targetLower = searchVal.toLowerCase();
    for (const row of rows.slice(0, 1000)) {
      const val = row[colName];
      if (typeof val === 'string' && val.toLowerCase() === targetLower) {
        return val;
      }
    }
    return null;
  }

  private static findDatasetValueMatches(
    prompt: string,
    stringCols: ColumnMetadata[],
    rows: any[]
  ): ValueMatch[] {
    const matches: ValueMatch[] = [];
    const lowerPrompt = prompt.toLowerCase();

    // Skip long free-text columns like Content
    const categoricalCols = stringCols.filter(c => !/^(content|text|description|body|notes?)$/i.test(c.name));

    const candidates: Array<{ col: string; val: string; lowerVal: string }> = [];
    for (const col of categoricalCols) {
      const seen = new Set<string>();
      for (const row of rows.slice(0, 1000)) {
        const raw = row[col.name];
        if (typeof raw !== 'string') continue;
        const trimmed = raw.trim();
        if (trimmed.length < 2 || trimmed.length > 50) continue;
        const lv = trimmed.toLowerCase();
        if (!seen.has(lv)) {
          seen.add(lv);
          candidates.push({ col: col.name, val: trimmed, lowerVal: lv });
        }
        if (seen.size > 200) break;
      }
    }

    // Longest values first so "Coffee Maker" matches before "Coffee"
    candidates.sort((a, b) => b.lowerVal.length - a.lowerVal.length);

    for (const cand of candidates) {
      // Skip if value is identical to a column name
      if (stringCols.some(c => c.name.toLowerCase() === cand.lowerVal)) continue;

      const escaped = cand.lowerVal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`\\b${escaped}\\b`, 'i');
      const m = regex.exec(lowerPrompt);
      if (m) {
        const prefix = lowerPrompt.slice(Math.max(0, m.index - 16), m.index);
        const negated = /\b(?:not|except|excluding|without)\s*$/i.test(prefix);
        matches.push({
          column: cand.col,
          exactValue: cand.val,
          negated,
          startIndex: m.index,
          endIndex: m.index + m[0].length
        });
      }
    }

    return matches;
  }

  private static toSqlAlias(name: string): string {
    return name.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'Value';
  }
}
