# shellcheck shell=bash
# Shared output redaction. Sourcing this file only defines functions.

factory_redaction_user() { id -un 2>/dev/null || true; }

# Allow apostrophes inside a home-directory name while keeping closing quotes in the output.
factory_redaction_home_pattern() {
  printf '%s\n' '/(Users|home)/([^/\s\x27"`<>)\]]|\x27+[^/\s\x27"`<>)\],])+'
}

# stdin → stdout. The runner may pass its public GitHub login to keep that attribution intact.
factory_redact_output() {
  local host
  host=$(hostname 2>/dev/null || true)
  R_HOME=${HOME:-} R_HOMES=$(factory_redaction_home_pattern) R_HOST=$host R_SHORT=${host%%.*} \
    R_USER=$(factory_redaction_user) R_PUBLIC=${1:-} perl -pe '
    BEGIN {
      ($home, $homes, $user) = @ENV{qw(R_HOME R_HOMES R_USER)};
      @hosts = grep { length($_) >= 3 } @ENV{qw(R_HOST R_SHORT)};
      $user = "" if length($user) < 3 || $user eq $ENV{R_PUBLIC};
    }
    s/\Q$home\E/~/g if length($home) > 1;
    s#$homes#~#g;
    for my $h (@hosts) { s/(?<![[:alnum:]_-])\Q$h\E(?![[:alnum:]_-])/<host>/gi }
    s/(?<![[:alnum:]_-])\Q$user\E(?![[:alnum:]_-])/<user>/g if $user ne "";
    s/\barn:aws[a-zA-Z-]*:[^\s"\x27`<>)\]]+/<redacted>/g;
    s/\b[0-9]{12}\b/<redacted>/g if /aws|account/i;
    s/\b(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|A[KS]IA[0-9A-Z]{16}|xox[abprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{35})/<redacted>/g;
    s/-----BEGIN [A-Z ]*PRIVATE KEY-----/<redacted>/g;'
}
