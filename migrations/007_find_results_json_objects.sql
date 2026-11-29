-- Find results were written as JSON strings inside jsonb (#391): unwrap them into the JSON objects they hold.

update finds set result = (result #>> '{}')::jsonb where jsonb_typeof(result) = 'string';
