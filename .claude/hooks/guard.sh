#!/usr/bin/env bash
# PreToolUse hook for interactive Claude sessions: a nudge toward the house rules, not a fence.
# (Headless factory agents are fenced by the runner's allowlist, scripts/factory/agent-settings.json.)
#
# Denies, with a reason that says what to do instead:
#   Bash: touching .env / .env.* (not .env.example) · git add -A|--all|. · force pushes and pushes to the base
#   branch · --no-verify · running test runners directly (tests run once, through scripts/factory/gate.sh)
#   Read/Edit/Write/MultiEdit/NotebookEdit: a file named .env or .env.* (not .env.example)
#
# Reads the hook JSON on stdin. Prints a deny decision, or nothing (the normal permission rules apply).
# Always exits 0 and fails open: malformed input, no jq or no perl → allow. Bash 3.2 compatible.

GUARD_ENV_REASON='.env files hold secrets and stay out of the session. For variable names read .env.example; to set a value, ask the human to edit .env (keys are read server-side only, AGENTS.md C1).'
export GUARD_ENV_REASON

command -v jq >/dev/null 2>&1 || exit 0
# Windows' native jq.exe writes CRLF, which turned every tool name into "Bash\r" and failed open (#79).
# -b (--binary) makes it write LF; it's only switched on where jq actually emits a CR. The probe prints two
# lines because Git Bash drops a CR at the very end of a $(…), so only a mid-output CR shows.
case $(printf '[1,2]' | jq -r '.[]' 2>/dev/null) in *$'\r'*) jq() { command jq -b "$@"; } ;; esac
# Lines: the tool, the cwd, a file path, then the command (which may span lines). jq reads stdin.
parsed=$(jq -r '(.tool_name // "" | tostring), (.cwd // "" | tostring),
  (.tool_input.file_path // .tool_input.notebook_path // "" | tostring),
  (.tool_input.command | if type == "string" then . else "" end)' 2>/dev/null) || exit 0
nl='
'
tool=${parsed%%"$nl"*}; parsed=${parsed#*"$nl"}
cwd=${parsed%%"$nl"*}; parsed=${parsed#*"$nl"}
path=${parsed%%"$nl"*}
cmd=${parsed#*"$nl"}

case $tool in
  Read | Edit | Write | MultiEdit | NotebookEdit)
    case ${path##*/} in
      .env.example) ;;
      .env | .env.*)
        printf '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"%s"}}\n' "$GUARD_ENV_REASON" ;;
    esac
    exit 0 ;;
  Bash) ;;
  *) exit 0 ;;
esac
[ -n "$cmd" ] || exit 0
command -v perl >/dev/null 2>&1 || exit 0
dir=${CLAUDE_PROJECT_DIR:-$cwd}

# The configured base and test commands, layered as in config.sh: factory.config, then factory.local from the
# main checkout, then values already in the environment. The main checkout comes from a worktree's .git file,
# without running git.
main=$dir
if [ -f "$dir/.git" ] && read -r gd <"$dir/.git"; then
  gd=${gd#gitdir: }
  case $gd in /*) ;; *) gd="$dir/$gd" ;; esac
  case $gd in */worktrees/*) main=${gd%/worktrees/*}; main=${main%/*} ;; esac
fi
env_base=${FACTORY_BASE:-} env_test=${FACTORY_TEST_CMD:-} env_files=${FACTORY_TEST_FILES_CMD:-}
FACTORY_BASE= FACTORY_TEST_CMD= FACTORY_TEST_FILES_CMD=
for f in "$dir/factory.config" "$main/factory.local"; do
  [ -f "$f" ] && . "$f" >/dev/null 2>&1 </dev/null
done
GUARD_BASE=${env_base:-$FACTORY_BASE}
GUARD_TEST_CMD=${env_test:-$FACTORY_TEST_CMD}
GUARD_TEST_FILES_CMD=${env_files:-$FACTORY_TEST_FILES_CMD}
# Test runners that are a program of their own; the perl side builds its pattern from the same list.
GUARD_RUNNERS='vitest jest mocha ava pytest py.test rspec phpunit'
export GUARD_BASE GUARD_TEST_CMD GUARD_TEST_FILES_CMD GUARD_RUNNERS GUARD_DIR="$dir"

# Fast path: the command contains nothing any rule looks for (most ls, cat, grep, mkdir calls).
check=
case $cmd in
  *.env* | *git* | *test* | *spec* | *e2e* | *npm* | *npx* | *yarn* | *bun* | *playwright* | *cypress* | *sh*-*c* \
  | *"${GUARD_TEST_CMD:-$nl$nl}"* | *"${GUARD_TEST_FILES_CMD:-$nl$nl}"*) check=1 ;;
esac
for r in $GUARD_RUNNERS; do case $cmd in *"$r"*) check=1 ;; esac; done
[ -n "$check" ] || exit 0

read -r -d '' PROG <<'PERL'
use strict;
use warnings;

my $base_name = length($ENV{GUARD_BASE} // '') ? $ENV{GUARD_BASE} : 'main';
my %protected = map { $_ => 1 } ('main', 'master', $base_name);
my $GATE = 'scripts/factory/gate.sh';
my %reason = (
  env   => $ENV{GUARD_ENV_REASON},
  add   => 'Stage explicit paths (git add path/to/file ...), never git add -A, --all or "." : it sweeps in '
         . 'other sessions\' files and secrets (AGENTS.md W6). Check git status, then add what you changed.',
  push  => "Don't force-push or push to $base_name. Push your own branch (git push -u origin HEAD) and open a "
         . "PR; $base_name changes only through reviewed merges.",
  hooks => "Don't skip git hooks (--no-verify / -n). Fix what the hook reports, then commit normally.",
  test  => "Tests run once, at the end of a feature (AGENTS.md W3): when the feature is complete, run "
         . "$GATE --issue <N> (or /verify). It runs build, lint, the red proof and the full suite under "
         . "the machine-wide lock.",
);

sub deny { die { why => $_[0] } }
sub base { my $p = shift // ''; $p =~ s{.*/}{}; $p }

# skip_opts \@words [, qr/options that take a value/]: drop the leading options.
sub skip_opts {
  my ($a, $takes_value) = @_;
  while (@$a && $a->[0] =~ /^-/) { my $o = shift @$a; shift @$a if $takes_value && $o =~ $takes_value }
}

# Split a command line into simple commands (lists of words), honouring quotes and escapes.
# Words of $(...) inside double quotes are re-checked by check_line.
sub parse {
  my ($s) = @_;
  my (@cmds, @words);
  my ($w, $have) = ('', 0);
  my $end_word = sub { push @words, $w if $have; ($w, $have) = ('', 0) };
  my $end_cmd = sub { $end_word->(); push @cmds, [@words] if @words; @words = () };
  my ($i, $n) = (0, length $s);
  while ($i < $n) {
    my $c = substr($s, $i, 1);
    if ($c eq "'") {
      my $j = index($s, "'", $i + 1); $j = $n if $j < 0;
      $w .= substr($s, $i + 1, $j - $i - 1); $have = 1; $i = $j + 1;
    } elsif ($c eq '"') {
      my $j = $i + 1;
      while ($j < $n) {
        my $d = substr($s, $j, 1);
        if ($d eq '\\' && $j + 1 < $n) { $w .= substr($s, $j + 1, 1); $j += 2; next }
        last if $d eq '"';
        $w .= $d; $j++;
      }
      $have = 1; $i = $j + 1;
    } elsif ($c eq '\\') {
      $w .= substr($s, $i + 1, 1); $have = 1; $i += 2;
    } elsif ($c eq '$' && substr($s, $i + 1, 1) eq '(') {
      $end_cmd->(); $i += 2;
    } elsif ($c =~ /[;&|()`\n]/) {
      $end_cmd->(); $i++;
    } elsif ($c =~ /[\s<>]/) {
      $end_word->(); $i++;
    } else {
      $w .= $c; $have = 1; $i++;
    }
  }
  $end_cmd->();
  return @cmds;
}

sub current_branch {
  my $d = $ENV{GUARD_DIR} || '.';
  open(my $fh, "-|", "git", "-C", $d, "symbolic-ref", "--quiet", "--short", "HEAD") or return "";   # no shell
  my $b = <$fh> // "";
  close $fh;
  chomp $b;
  return $b;
}

sub check_git {
  my @g = @_;
  skip_opts(\@g, qr/^(?:-C|-c|--git-dir|--work-tree|--namespace|--exec-path)$/);
  my $sub = shift(@g) // '';
  deny('hooks') if grep { $_ eq '--no-verify' } @g;
  if ($sub eq 'add') {
    deny('add') if grep { m{^(?:--all|\.|\./|:/|:/:|:)$} || /^-[a-zA-Z]*A[a-zA-Z]*$/ } @g;
  } elsif ($sub eq 'commit') {
    while (@g) {
      my $x = shift @g;
      next unless $x =~ /^-[a-zA-Z]+$/;
      deny('hooks') if $x =~ /n/;
      shift @g if $x =~ /[mFCc]$/;   # the next word is a message, file or commit
    }
  } elsif ($sub eq 'push') {
    my @pos;
    for my $x (@g) {
      if ($x =~ /^--(?:force(?:-with-lease(?:=.*)?|-if-includes)?|mirror|all)$/) { deny('push') }
      elsif ($x =~ /^-[a-zA-Z]+$/) { deny('push') if $x =~ /f/ }
      elsif ($x !~ /^-/) { push @pos, $x }
    }
    shift @pos;   # the remote
    deny('push') if !@pos && $protected{ current_branch() };
    for my $r (@pos) {
      deny('push') if $r =~ /^\+/;
      my $dst = $r =~ /:/ ? (split /:/, $r, 2)[1] : $r;
      $dst =~ s{^refs/heads/}{};
      $dst = current_branch() if $dst eq 'HEAD' || $dst eq '@';
      deny('push') if $protected{$dst};
    }
  }
}

# Programs whose subcommand runs tests (for python: the -m module).
my %TEST_SUBCOMMANDS = (
  go => qr/^test$/, cargo => qr/^(?:test|nextest)$/, deno => qr/^test$/, dotnet => qr/^test$/, mix => qr/^test$/,
  swift => qr/^test$/, playwright => qr/^(?:test|run)$/, cypress => qr/^(?:test|run)$/,
  python => qr/^(?:pytest|unittest)$/,
);
my $RUNNERS = do { my $alt = join "|", map { quotemeta } split " ", $ENV{GUARD_RUNNERS} // ""; qr/^(?:$alt)$/ };

sub is_pm_test {   # npm/pnpm/yarn/bun <args>: is this a test script?
  my @a = @_;
  skip_opts(\@a, qr/^(?:--prefix|-C|--dir|--cwd|--filter|-F|-w|--workspace)$/);
  my $sub = shift(@a) // '';
  return 1 if $sub =~ /^(?:t|tst|test|it|cit|install-test|install-ci-test)$/;
  my $script = $sub;
  if ($sub =~ /^(?:run|run-script|exec|dlx)$/) {
    skip_opts(\@a);
    $script = $a[0] // '';
  }
  return 1 if base($script) =~ $RUNNERS;
  return 1 if $script =~ /(?:^|[^a-z])(?:test|e2e|spec)/i;
  return 0;
}

sub check_words {
  my @w = @_;
  while (@w) {   # env assignments and wrappers that run the rest as a command
    if ($w[0] =~ /^[A-Za-z_][A-Za-z0-9_]*=/) { shift @w; next }
    my $b = base($w[0]);
    if ($b =~ /^(?:sudo|env|time|nice|nohup|command|exec|xargs|caffeinate)$/) { shift @w; skip_opts(\@w); next }
    if ($b =~ /^g?timeout$/) { shift @w; skip_opts(\@w); shift @w; next }
    last;
  }
  return unless @w;
  my $prog = $w[0];
  my $b = base($prog);

  if ($b =~ /^(?:ba|z|da|k)?sh$/) {
    for my $i (1 .. $#w - 1) { if ($w[$i] =~ /^-[a-z]*c[a-z]*$/) { check_line($w[$i + 1]); last } }
    return;
  }
  if ($b eq 'eval') { check_line(join ' ', @w[1 .. $#w]); return }
  return if $prog =~ m{(?:^|/)\Q$GATE\E$};
  check_git(@w[1 .. $#w]) if $b eq 'git';

  # The configured suite, word for word.
  for my $tc (grep { length } ($ENV{GUARD_TEST_CMD} // '', $ENV{GUARD_TEST_FILES_CMD} // '')) {
    my ($t) = parse($tc);
    next unless $t && @$t <= @w;
    deny('test') if join("\0", @$t) eq join("\0", @w[0 .. $#$t]);
  }

  my @r = @w;   # package runners that run the next word as a program
  while (@r) {
    my $rb = base($r[0]);
    if ($rb =~ /^(?:npx|bunx|pnpx)$/) { shift @r; skip_opts(\@r); next }
    if ($rb =~ /^(?:uv|poetry|pipenv|pdm|hatch|rye)$/ && @r > 1 && $r[1] eq 'run') { splice @r, 0, 2; skip_opts(\@r); next }
    if ($rb eq 'bundle' && @r > 1 && $r[1] eq 'exec') { splice @r, 0, 2; next }
    last;
  }
  return unless @r;
  my $rb = base($r[0]);
  deny('test') if $rb =~ $RUNNERS;
  deny('test') if $rb =~ /^(?:npm|pnpm|yarn|bun)$/ && is_pm_test(@r[1 .. $#r]);
  $rb =~ s/^python[0-9.]*$/python/;
  my $sub = $rb eq 'python' ? (join(' ', @r) =~ /(?:^| )-m (\S+)/)[0] // '' : $r[1] // '';
  deny('test') if exists $TEST_SUBCOMMANDS{$rb} && $sub =~ $TEST_SUBCOMMANDS{$rb};
}

sub check_env_paths {   # any path whose last component is .env or .env.* (but not .env.example)
  my ($s) = @_;
  while ($s =~ m{(?:^|[\s'"`=:/<>(|;&])(\.env[^\s'"`;|&()<>]*)}g) {
    my $p = $1;
    deny('env') if $p ne '.env.example' && $p =~ /^\.env(?:[.*?\[].*)?$/;
  }
}

sub check_line {
  my ($line) = @_;
  check_env_paths($line);
  for my $c (parse($line)) {
    check_words(@$c);
    for my $w (@$c) { check_line(substr($w, index($w, '$(') + 2)) if index($w, '$(') >= 0 }
  }
}

my $verdict = eval { check_line($ARGV[0]); 1 };
exit 0 if $verdict;
my $err = $@;
exit 0 unless ref $err eq 'HASH';   # a bug in here must never block the session
my $r = $reason{ $err->{why} };
$r =~ s/(["\\])/\\$1/g;
print qq({"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"$r"}}\n);
PERL

perl -e "$PROG" -- "$cmd" 2>/dev/null
exit 0
