param([string]$InputPath,[string]$OutputPath)
$ErrorActionPreference = 'Stop'
Add-Type -CompilerOptions '/optimize+' -TypeDefinition @'
using System;
using System.IO;
using System.Linq;
using System.Numerics;
using System.Security.Cryptography;
using System.Text;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

public static class CalendarWX {
    const int Cells = 53, Columns = 63;
    const ulong Full = (1UL << Columns) - 1, Board = (1UL << Cells) - 1;
    static int finished;

    sealed class Solver {
        readonly ulong[][] columns;
        readonly ulong[] neighbours;
        readonly (int shift, ulong mask)[] moves;
        readonly ulong[] failed = new ulong[1 << 20];
        readonly sbyte[] cache = new sbyte[Cells * Cells * Cells];
        public Solver(ulong[] rows, ulong[] neighbours) {
            this.neighbours = neighbours;
            var directions = new Dictionary<int, ulong>();
            for (int i = 0; i < Cells; i++)
                for (ulong adjacent = neighbours[i]; adjacent != 0; adjacent &= adjacent - 1) {
                    int shift = BitOperations.TrailingZeroCount(adjacent) - i;
                    directions.TryGetValue(shift, out ulong mask);
                    directions[shift] = mask | (1UL << i);
                }
            moves = directions.Select(d => (d.Key, d.Value)).ToArray();
            columns = Enumerable.Range(0, Columns)
                .Select(i => rows.Where(row => (row & (1UL << i)) != 0).ToArray()).ToArray();
        }
        bool Search(ulong occupied) {
            if (occupied == Full) return true;
            int slot = (int)((occupied * 11400714819323198485UL) >> 44);
            if (failed[slot] == occupied) return false;
            ulong free = Board & ~occupied;
            // If a region is sealed by placements, it must admit whole pentominoes.
            while (free != 0) {
                ulong region = free & (0UL - free);
                ulong previous;
                do {
                    previous = region;
                    ulong reach = 0;
                    foreach (var (shift, mask) in moves)
                        reach |= shift > 0 ? (region & mask) << shift : (region & mask) >> -shift;
                    region |= free & reach;
                } while (region != previous);
                if (BitOperations.PopCount(region) % 5 != 0) {
                    failed[slot] = occupied;
                    return false;
                }
                free ^= region;
            }
            ulong[] best = null;
            int fewest = int.MaxValue;
            for (ulong remaining = Full ^ occupied; remaining != 0; remaining &= remaining - 1) {
                var rows = columns[BitOperations.TrailingZeroCount(remaining)];
                int count = 0;
                foreach (ulong row in rows)
                    if ((row & occupied) == 0 && ++count >= fewest) break;
                if (count >= fewest) continue;
                if (count == 0) return false;
                best = rows;
                fewest = count;
                if (count == 1) break;
            }
            foreach (ulong row in best)
                if ((row & occupied) == 0 && Search(occupied | row)) return true;
            failed[slot] = occupied;
            return false;
        }
        public bool Fits(int a, int b, int c) {
            if (a > b) (a,b) = (b,a);
            if (b > c) (b,c) = (c,b);
            if (a > b) (a,b) = (b,a);
            int index = (a * Cells + b) * Cells + c;
            if (cache[index] != 0) return cache[index] > 0;
            ulong holes = (1UL << a) | (1UL << b) | (1UL << c);
            ulong remaining = Board ^ holes;
            // Every connected component after removing the date must have area divisible by five.
            while (remaining != 0) {
                ulong group = 0, front = remaining & (0UL - remaining);
                do {
                    group |= front;
                    ulong reach = 0;
                    for (ulong pending = front; pending != 0; pending &= pending - 1)
                        reach |= neighbours[BitOperations.TrailingZeroCount(pending)];
                    front = reach & remaining & ~group;
                } while (front != 0);
                if (BitOperations.PopCount(group) % 5 != 0) {
                    cache[index] = -1;
                    return false;
                }
                remaining ^= group;
            }
            bool ok = Search(holes);
            cache[index] = (sbyte)(ok ? 1 : -1);
            return ok;
        }
    }

    static void Optimize(string name, Solver solver, int[][] dates, int[] prior, string output, int steps) {
        var incident = Enumerable.Range(0, Cells)
            .Select(i => Enumerable.Range(0, dates.Length).Where(j => dates[j].Contains(i)).ToArray()).ToArray();
        var random = new Random(149 + name[0]);
        int[] placement = Enumerable.Range(0, Cells).ToArray();
        bool[] bad = new bool[dates.Length];
        int[] changes = new int[dates.Length];
        bool Misses(int i) {
            int[] d = dates[i];
            return !solver.Fits(placement[d[0]], placement[d[1]], placement[d[2]]);
        }
        int Scan() {
            int n = 0;
            for (int i = 0; i < dates.Length; i++)
                if ((bad[i] = Misses(i))) n++;
            return n;
        }
        int count = Scan();
        if (steps == 0) {
            placement = (int[])prior.Clone();
            count = Scan();
            File.WriteAllText(output, name + " " + string.Join(" ", placement) + Environment.NewLine
                + string.Join(" ", Enumerable.Range(0, dates.Length).Where(k => bad[k])));
            Volatile.Write(ref finished, 1);
            return;
        }
        Console.WriteLine("{0}: original labels {1} misses", name, count);
        int[] champion = (int[])placement.Clone();
        int record = count;
        placement = (int[])prior.Clone();
        count = Scan();
        if (count < record) { champion = (int[])placement.Clone(); record = count; }
        placement = (int[])champion.Clone();
        count = Scan();
        Console.WriteLine("{0}: best seed {1} misses", name, count);
        for (int step = 0; step < steps && record > 0 && Volatile.Read(ref finished) == 0; step++) {
            if (step % 5000 == 0) {
                placement = (int[])champion.Clone();
                count = Scan();
            }
            int target = random.Next(count), date = -1;
            for (int k = 0; k < bad.Length; k++) if (bad[k] && target-- == 0) { date = k; break; }
            int a = dates[date][random.Next(3)], b = random.Next(Cells);
            if (a == b) continue;
            (placement[a], placement[b]) = (placement[b], placement[a]);
            int size = 0, delta = 0;
            foreach (int k in incident[a])
                if (Misses(k) != bad[k]) { changes[size++] = k; delta += bad[k] ? -1 : 1; }
            foreach (int k in incident[b])
                if (!dates[k].Contains(a) && Misses(k) != bad[k]) { changes[size++] = k; delta += bad[k] ? -1 : 1; }
            double heat = (step / 5000 % 4 + 1) * .55 * (1 - step % 5000 / 5000.0) + .08;
            if (delta > 0 && random.NextDouble() >= Math.Exp(-delta / heat)) {
                (placement[a], placement[b]) = (placement[b], placement[a]);
                continue;
            }
            for (int k = 0; k < size; k++) bad[changes[k]] = !bad[changes[k]];
            count += delta;
            if (count < record) {
                record = count;
                champion = (int[])placement.Clone();
                Console.WriteLine("{0}: step {1}, {2} misses", name, step, record);
                File.WriteAllText(output + "." + name, record + " " + string.Join(" ", champion));
            }
        }
        if (record == 0 && Interlocked.CompareExchange(ref finished, 1, 0) == 0)
            File.WriteAllText(output, name + " " + string.Join(" ", champion));
        Console.WriteLine("{0}: best {1} misses", name, record);
    }

    static (int count, int[] placement, int[] missing) Refine(string name, Solver solver, int[][] dates, int[] seed, int steps, string output) {
        const int Cycle = 16000;
        var misses = new byte[Cells * Cells * Cells];
        int Index(int a, int b, int c) => (a * Cells + b) * Cells + c;
        for (int a = 0; a < Cells; a++)
            for (int b = a + 1; b < Cells; b++)
                for (int c = b + 1; c < Cells; c++)
                    if (!solver.Fits(a,b,c)) {
                        misses[Index(a,b,c)] = misses[Index(a,c,b)] = misses[Index(b,a,c)] = 1;
                        misses[Index(b,c,a)] = misses[Index(c,a,b)] = misses[Index(c,b,a)] = 1;
                    }

        var random = new Random(518 + name[0] * 17 + name[name.Length - 1]);
        var incident = Enumerable.Range(0, Cells)
            .Select(i => Enumerable.Range(0, dates.Length).Where(j => dates[j].Contains(i)).ToArray()).ToArray();
        var first = dates.Select(d => d[0]).ToArray();
        var second = dates.Select(d => d[1]).ToArray();
        var third = dates.Select(d => d[2]).ToArray();
        int[] placement = (int[])seed.Clone(), best = (int[])seed.Clone();
        byte[] bad = new byte[dates.Length];
        int[] changed = new int[dates.Length], stamp = new int[dates.Length];
        int[] indexes = new int[dates.Length], missed = new int[dates.Length];
        int count = 0, size = 0, delta = 0;
        byte Status(int k) => misses[Index(placement[first[k]],placement[second[k]],placement[third[k]])];
        void Scan() {
            count = 0;
            for (int i = 0; i < dates.Length; i++)
                if ((bad[i] = Status(i)) != 0) { indexes[i] = count; missed[count++] = i; }
        }
        void Consider(int cell, int step) {
            foreach (int k in incident[cell]) {
                if (stamp[k] == step) continue;
                stamp[k] = step;
                int change = Status(k) - bad[k];
                if (change != 0) { changed[size++] = k; delta += change; }
            }
        }
        Scan();
        int record = count;
        Console.WriteLine("{0}: rechecked seed, {1} misses", name, record);
        for (int step = 1; step <= steps && record != 0 && Volatile.Read(ref finished) == 0; step++) {
            if (step % Cycle == 1) {
                placement = (int[])best.Clone();
                if ((step / Cycle) % 5 == 4) {
                    for (int i = 0; i < 12; i++) {
                        int x = random.Next(Cells), y = random.Next(Cells);
                        (placement[x],placement[y]) = (placement[y],placement[x]);
                    }
                }
                Scan();
            }
            if (count == 0) { record = 0; best = (int[])placement.Clone(); break; }
            int d = missed[random.Next(count)];
            int a = dates[d][random.Next(3)], b = random.Next(Cells);
            if (a == b) continue;
            int c = random.NextDouble() < .32 ? random.Next(Cells) : a;
            if (c == b) c = a;
            int x1 = placement[a], x2 = placement[b], x3 = placement[c];
            placement[a] = x2;
            placement[b] = x3;
            if (c != a) placement[c] = x1;
            size = delta = 0;
            Consider(a, step);
            Consider(b, step);
            if (c != a) Consider(c, step);
            double heat = (.7 + (step / Cycle % 9) * .75) * Math.Pow(1 - (step % Cycle) / (double)Cycle, 2) + .04;
            if (delta > 0 && random.NextDouble() >= Math.Exp(-delta / heat)) {
                placement[a] = x1;
                placement[b] = x2;
                if (c != a) placement[c] = x3;
                continue;
            }
            for (int i = 0; i < size; i++) {
                int k = changed[i];
                if ((bad[k] ^= 1) != 0) { indexes[k] = count; missed[count++] = k; }
                else {
                    int moved = missed[--count];
                    missed[indexes[k]] = moved;
                    indexes[moved] = indexes[k];
                }
            }
            if (count >= record) continue;
            record = count;
            best = (int[])placement.Clone();
            Console.WriteLine("{0}: step {1}, {2} misses", name, step, record);
            File.WriteAllText(output + "." + name, record + " " + string.Join(" ", best));
        }
        placement = best;
        Scan();
        if (count == 0) Volatile.Write(ref finished, 1);
        return (count, best, missed.Take(count).OrderBy(n => n).ToArray());
    }

    static (string status, int[] placement, long checkedStates) Exact(Solver solver, int[][] dates, int[] seed, int limit, string checkpoint) {
        // Candidate order affects run time only. Give the seeded weekdays and months priority.
        int[] order = dates.Select(d => seed[d[2]]).Distinct()
            .Concat(dates.Select(d => seed[d[0]]).Distinct()).Concat(Enumerable.Range(0, Cells))
            .Distinct().ToArray();
        var allowed = new ulong[Cells,Cells];
        for (int a = 0; a < Cells; a++)
            for (int b = a + 1; b < Cells; b++)
                for (int c = b + 1; c < Cells; c++)
                    if (solver.Fits(order[a],order[b],order[c])) {
                        allowed[a,b] |= 1UL << c;
                        allowed[a,c] |= 1UL << b;
                        allowed[b,c] |= 1UL << a;
                    }
        for (int a = 0; a < Cells; a++)
            for (int b = a + 1; b < Cells; b++) allowed[b,a] = allowed[a,b];

        var dayCounts = dates.GroupBy(d => d[0]).ToDictionary(g => g.Key, g => g.Select(d => d[1]).Distinct().Count());
        int[] monthLabels = dayCounts.Keys.OrderByDescending(m => dayCounts[m]).ToArray();
        int[] dayLabels = dates.Where(d => d[0] == monthLabels.Last()).Select(d => d[1]).Distinct().ToArray();
        int[] lastDays = dates.GroupBy(d => d[1]).OrderBy(g => g.Count()).Take(2).Select(g => g.Key).ToArray();
        int[] weekLabels = dates.Select(d => d[2]).Distinct().ToArray();
        int[] result = new int[Cells];
        int[] weeks = new int[7], months = new int[12];
        ulong[][] joined = Enumerable.Range(0, 8).Select(_ => new ulong[Cells]).ToArray();
        ulong[][] reduced = Enumerable.Range(0, 8).Select(_ => new ulong[Cells]).ToArray();
        Array.Fill(joined[0], Board);
        long visited = 0;
        bool limited = false;
        int forcedFirst = -1, forcedSecond = -1;
        int Pop(ulong bits) => BitOperations.PopCount(bits);
        int First(ulong bits) => BitOperations.TrailingZeroCount(bits);
        ulong GetBit(int i) => 1UL << i;
        bool Stop() {
            if (Volatile.Read(ref finished) != 0) return true;
            if (++visited <= limit || limit == 0) return false;
            limited = true;
            return true;
        }
        bool Complete(ulong compatible, ulong usedMonths, ulong usedWeeks) {
            ulong choices = Board & ~(usedMonths | usedWeeks);
            for (ulong candidates31 = choices; candidates31 != 0; candidates31 &= candidates31 - 1) {
                int d31 = First(candidates31);
                for (ulong candidates30 = choices & ~GetBit(d31); candidates30 != 0; candidates30 &= candidates30 - 1) {
                    int d30 = First(candidates30);
                    ulong common = compatible & ~(GetBit(d30) | GetBit(d31));
                    if (Pop(common) < 29) continue;
                    int next31 = 0, february = -1;
                    foreach (int m in months) {
                        ulong row = joined[7][m];
                        if ((row & GetBit(d30)) == 0) {
                            if (february >= 0) { february = -2; break; }
                            february = m;
                        } else if ((row & GetBit(d31)) != 0) next31++;
                    }
                    if (february == -2 || next31 < 7) continue;
                    next31 = 0;
                    int next30 = 7;
                    foreach (int m in months) {
                        if ((joined[7][m] & GetBit(d30)) == 0) result[monthLabels[11]] = m;
                        else if ((joined[7][m] & GetBit(d31)) != 0 && next31 < 7) result[monthLabels[next31++]] = m;
                        else result[monthLabels[next30++]] = m;
                    }
                    result[lastDays[0]] = d31; result[lastDays[1]] = d30;
                    for (int i = 0; i < 29; i++, common &= common - 1) result[dayLabels[i]] = First(common);
                    for (int i = 0; i < 7; i++) result[weekLabels[i]] = weeks[i];
                    var unused = Board;
                    foreach (int label in monthLabels.Concat(dayLabels).Concat(lastDays).Concat(weekLabels))
                        unused &= ~GetBit(result[label]);
                    var labels = monthLabels.Concat(dayLabels).Concat(lastDays).Concat(weekLabels).ToHashSet();
                    for (int i = 0; i < Cells; i++) if (!labels.Contains(i)) {
                        result[i] = First(unused); unused &= unused - 1;
                    }
                    return true;
                }
            }
            return false;
        }
        bool ChooseMonths(int depth, ulong candidates, ulong days, ulong usedMonths, ulong usedWeeks) {
            if (Stop()) return false;
            if (depth == 12) return Complete(days, usedMonths, usedWeeks);
            int need = 12 - depth;
            if (Pop(candidates) < need || Pop(days) < 29) return false;
            // A common day must still have enough eligible months after the next choices.
            if (depth < 10) {
                ulong supported = 0;
                for (ulong remaining = days; remaining != 0; remaining &= remaining - 1) {
                    ulong bit = remaining & (0UL - remaining);
                    int count = 0;
                    for (ulong pending = candidates; pending != 0; pending &= pending - 1)
                        if ((joined[7][First(pending)] & bit) != 0 && ++count == need) {
                            supported |= bit;
                            break;
                        }
                }
                if (Pop(supported) < 29) return false;
                days = supported;
            }
            while (Pop(candidates) >= 12 - depth) {
                int m = First(candidates);
                candidates &= candidates - 1;
                ulong nextDays = days & joined[7][m] & ~GetBit(m);
                if (Pop(nextDays) < 29) continue;
                ulong valid = 0;
                for (ulong pending = candidates; pending != 0; pending &= pending - 1) {
                    int j = First(pending);
                    if (Pop(nextDays & joined[7][j] & ~GetBit(j)) >= 29) valid |= GetBit(j);
                }
                months[depth] = m;
                if (ChooseMonths(depth + 1, valid, nextDays, usedMonths | GetBit(m), usedWeeks)) return true;
                if (limited || Volatile.Read(ref finished) != 0) return false;
            }
            return false;
        }
        bool ChooseWeeks(int depth, int start, ulong usedWeeks, ulong monthMask, ulong dayMask, int replacements) {
            if (Stop()) return false;
            if (depth == 7) return ChooseMonths(0, monthMask, dayMask, 0, usedWeeks);
            int forced = depth == 0 ? forcedFirst : depth == 1 ? forcedSecond : -1;
            int last = forced >= 0 ? forced : Cells - (7 - depth);
            for (int w = forced >= 0 ? forced : start; w <= last; w++) {
                int left = replacements - (w >= 7 ? 1 : 0);
                int seededRemaining = Math.Max(0, 6 - w);
                if (left < 0 || seededRemaining + left < 6 - depth) break;
                ulong weeksWithW = usedWeeks | GetBit(w);
                ulong viableMonths = monthMask & ~GetBit(w), viableDays = dayMask & ~GetBit(w);
                ulong[] rows = joined[depth + 1], compact = reduced[depth + 1];
                for (ulong pending = viableMonths; pending != 0; pending &= pending - 1) {
                    int m = First(pending);
                    rows[m] = joined[depth][m] & allowed[m,w];
                    compact[m] = rows[m] & viableDays;
                    if (Pop(compact[m]) < 29) viableMonths &= ~GetBit(m);
                }
                if (Pop(viableMonths) < 12) continue;
                bool changed;
                do {
                    ulong supported = 0;
                    for (ulong days = viableDays; days != 0; days &= days - 1) {
                        ulong bit = days & (0UL - days);
                        int supporting = 0;
                        for (ulong pending = viableMonths; pending != 0; pending &= pending - 1)
                            if ((compact[First(pending)] & bit) != 0 && ++supporting == 12) {
                                supported |= bit; break;
                            }
                    }
                    changed = supported != viableDays;
                    viableDays = supported;
                    if (Pop(viableDays) < 29) break;
                    for (ulong pending = viableMonths; pending != 0; pending &= pending - 1) {
                        int m = First(pending);
                        compact[m] &= viableDays;
                        if (Pop(compact[m]) < 29) viableMonths &= ~GetBit(m);
                    }
                } while (changed && Pop(viableMonths) >= 12);
                if (Pop(viableMonths) < 12 || Pop(viableDays) < 29) continue;
                weeks[depth] = w;
                if (ChooseWeeks(depth + 1, w + 1, weeksWithW, viableMonths, viableDays, left)) return true;
                if (limited || Volatile.Read(ref finished) != 0) return false;
            }
            return false;
        }
        bool found = false;
        if (checkpoint == null) {
            foreach (int replacements in new[] { 0, 1, 7 }) {
                if (ChooseWeeks(0, 0, 0, Board, Board, replacements)) { found = true; break; }
                if (limited || Volatile.Read(ref finished) != 0) break;
            }
        } else {
            // Each pair identifies a disjoint group by its first two weekdays in the seeded order.
            var completed = File.Exists(checkpoint) ? File.ReadAllLines(checkpoint).ToHashSet() : new HashSet<string>();
            int pending = 0;
            Console.WriteLine("Checkpoint {0}: {1} groups completed", Path.GetFileName(checkpoint), completed.Count);
            for (int a = 0; a <= Cells - 7 && !found && !limited && Volatile.Read(ref finished) == 0; a++) {
                for (int b = a + 1; b <= Cells - 6; b++) {
                    string group = a + ":" + b;
                    if (completed.Contains(group)) continue;
                    forcedFirst = a; forcedSecond = b;
                    if (ChooseWeeks(0, 0, 0, Board, Board, 7)) { found = true; break; }
                    if (limited || Volatile.Read(ref finished) != 0) break;
                    File.AppendAllText(checkpoint, group + Environment.NewLine);
                    if (++pending % 40 == 0) Console.WriteLine("{0}: {1} groups completed", Path.GetFileName(checkpoint), completed.Count + pending);
                }
            }
        }
        return (found ? "found" : limited ? "limit" : Volatile.Read(ref finished) != 0 ? "stopped" : "excluded",
            found ? result.Select(i => order[i]).ToArray() : result, visited);
    }

    public static void Run(string input, string output) {
        var lines = File.ReadAllLines(input);
        var neighbours = lines[0].Split(' ').Select(ulong.Parse).ToArray();
        var prior = lines[1].Split(' ').Select(int.Parse).ToArray();
        int count = int.Parse(lines[2]);
        var dates = lines.Skip(3).Take(count).Select(l => l.Split(' ').Select(int.Parse).ToArray()).ToArray();
        int sets = int.Parse(lines[3 + count]);
        int steps = int.Parse(lines[4 + count + 4 * sets]);
        int rank = int.Parse(lines[5 + count + 4 * sets]);
        string mode = lines[6 + count + 4 * sets];
        bool dateSample = mode == "date-sample";
        var parallel = new ParallelOptions { MaxDegreeOfParallelism = 8 };
        int GetLine(int i) => 4 + count + 4 * i;
        int[] GetSeed(int i) => lines[GetLine(i) + 3].Length == 0 ? prior : lines[GetLine(i) + 3].Split(' ').Select(int.Parse).ToArray();
        Solver GetSolver(int i) {
            int line = GetLine(i);
            var adjacent = lines[line + 2].Length == 0 ? neighbours : lines[line + 2].Split(' ').Select(ulong.Parse).ToArray();
            return new Solver(lines[line + 1].Split(' ').Select(ulong.Parse).ToArray(), adjacent);
        }
        int[] indices = Enumerable.Range(0, sets).ToArray();
        if (mode == "refine" && steps > 0) {
            var results = new (int count, int[] placement, int[] missing)[sets];
            Parallel.For(0, sets, parallel, i => {
                results[i] = Refine(lines[GetLine(i)], GetSolver(i), dates, GetSeed(i), steps, output);
            });
            int winner = indices.OrderBy(i => results[i].count).First();
            var result = results[winner];
            File.WriteAllText(output, lines[GetLine(winner)] + " " + string.Join(" ", result.placement)
                + Environment.NewLine + string.Join(" ", result.missing));
            return;
        }
        if (rank > 0) {
            int[] scores = new int[sets];
            var random = new Random(2487);
            int[] sampledDates = Enumerable.Range(0, count).OrderBy(_ => random.Next()).Take(420).ToArray();
            int sampleSize = mode.EndsWith("quick") || mode == "quick-sample" ? 100 : 400;
            var sample = Enumerable.Range(0, sampleSize).Select(_ => {
                int a = random.Next(Cells), b, c;
                do { b = random.Next(Cells); } while (b == a);
                do { c = random.Next(Cells); } while (c == a || c == b);
                return (a,b,c);
            }).ToArray();
            Parallel.For(0, sets, parallel, i => {
                var solver = GetSolver(i);
                var seed = GetSeed(i);
                scores[i] = dateSample ? sampledDates.Count(d => !solver.Fits(seed[dates[d][0]],seed[dates[d][1]],seed[dates[d][2]]))
                    : sample.Count(t => !solver.Fits(t.a,t.b,t.c));
                if (sets < 200 || scores[i] < sampleSize * .22)
                    Console.WriteLine("{0}: sampled {1} misses", lines[GetLine(i)], scores[i]);
            });
            indices = indices.OrderBy(i => scores[i]).Take(rank).ToArray();
        }
        if (mode.StartsWith("exact")) {
            var results = new string[sets];
            var winners = new int[sets][];
            Parallel.ForEach(indices, parallel, i => {
                string name = lines[GetLine(i)];
                int[] seed = GetSeed(i);
                string checkpoint = null;
                if (mode.StartsWith("exact-resume")) {
                    string searchKey = lines[0] + "\n" + string.Join("\n", lines.Skip(3).Take(count))
                        + "\n" + string.Join(" ", seed) + "\n" + lines[GetLine(i) + 1] + "\n" + lines[GetLine(i) + 2];
                    string fingerprint = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(searchKey))).Substring(0, 16);
                    checkpoint = output + "." + name + "." + fingerprint + ".progress";
                }
                var result = Exact(GetSolver(i), dates, seed, steps, checkpoint);
                results[i] = name + " " + result.status + " (" + result.checkedStates + " states)";
                Console.WriteLine(results[i]);
                if (result.status == "found") {
                    winners[i] = result.placement;
                    if (!mode.EndsWith("-all")) Volatile.Write(ref finished, 1);
                }
            });
            var summary = indices.Select(i => results[i]).ToArray();
            File.WriteAllLines(output + ".summary", summary);
            int first = Array.FindIndex(winners, winner => winner != null);
            if (first >= 0)
                File.WriteAllText(output, lines[GetLine(first)] + " " + string.Join(" ", winners[first]));
            else File.WriteAllText(output, "NO_LAYOUT" + Environment.NewLine + string.Join("; ", summary));
            return;
        }
        Parallel.ForEach(indices, parallel, i => {
            if (Volatile.Read(ref finished) != 0) return;
            Optimize(lines[GetLine(i)], GetSolver(i), dates, GetSeed(i), output, steps);
        });
        if (finished == 0) throw new Exception("No zero-miss layout found in this run.");
    }
}
'@
[CalendarWX]::Run($InputPath,$OutputPath)
