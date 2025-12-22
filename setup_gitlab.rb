
# GitLab Setup Script
u = User.find_by_username('root')
token_name = 'XCodeReviewerToken'
existing_token = u.personal_access_tokens.find_by(name: token_name)
if existing_token
  existing_token.destroy
end

t = u.personal_access_tokens.create(scopes: [:api, :read_repository, :write_repository], name: token_name, expires_at: 1.year.from_now)
t.token = 'glpat-XCodeReviewerTestToken123' # Try to set a readable one if possible
t.save!

p = Project.find_by_full_path('root/demo-project')
unless p
  p = Project.create(name: 'demo-project', path: 'demo-project', namespace: u.namespace, creator: u)
end

File.write('/tmp/gitlab_setup_result.json', {
  token: t.token,
  project_url: p.http_url_to_repo
}.to_json)
puts "SUCCESS: Result written to /tmp/gitlab_setup_result.json"
