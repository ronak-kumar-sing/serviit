import { useAuthStore } from '@/store/authStore';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useNavigate } from 'react-router-dom';
import { logout as logoutApi } from '@/services/authService';
import { toast } from 'sonner';
import { User, LogOut, Settings, Briefcase } from 'lucide-react';

export default function DashboardPage() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await logoutApi();
      logout();
      toast.success('Logged out successfully');
      navigate('/login');
    } catch (error) {
      toast.error('Failed to logout');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-bold text-slate-900">Serviit</h1>
            <Button variant="outline" onClick={handleLogout}>
              <LogOut className="mr-2 h-4 w-4" />
              Logout
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid gap-6">
          {/* Welcome Card */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-5 w-5" />
                Welcome, {user?.firstName} {user?.lastName}!
              </CardTitle>
              <CardDescription>
                Role: <span className="font-medium capitalize">{user?.role}</span>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <p className="text-sm text-slate-600">
                  <strong>Phone:</strong> {user?.user_phone}
                </p>
                {user?.email && (
                  <p className="text-sm text-slate-600">
                    <strong>Email:</strong> {user?.email}
                  </p>
                )}
                <p className="text-sm text-slate-600">
                  <strong>Username:</strong> {user?.user_name}
                </p>
                <p className="text-sm text-slate-600">
                  <strong>Status:</strong>{' '}
                  <span className={user?.isActive ? 'text-green-600' : 'text-red-600'}>
                    {user?.isActive ? 'Active' : 'Inactive'}
                  </span>
                </p>
                {user?.role === 'provider' && (
                  <p className="text-sm text-slate-600">
                    <strong>Approval Status:</strong>{' '}
                    <span
                      className={
                        user?.providerProfile?.isApproved ? 'text-green-600' : 'text-amber-600'
                      }
                    >
                      {user?.providerProfile?.isApproved ? 'Approved' : 'Pending Approval'}
                    </span>
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Provider Alert */}
          {user?.role === 'provider' && !user?.providerProfile?.isApproved && (
            <Card className="border-amber-200 bg-amber-50">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-amber-900">
                  <Briefcase className="h-5 w-5" />
                  Complete Your Provider Profile
                </CardTitle>
                <CardDescription className="text-amber-800">
                  Your provider account is pending approval. Complete your profile to start offering services.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button variant="default">
                  Complete Profile
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Quick Actions */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <Card className="cursor-pointer hover:shadow-lg transition-shadow">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <User className="h-5 w-5" />
                  Profile
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-slate-600">View and edit your profile information</p>
              </CardContent>
            </Card>

            <Card className="cursor-pointer hover:shadow-lg transition-shadow">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Settings className="h-5 w-5" />
                  Settings
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-slate-600">Manage your account settings</p>
              </CardContent>
            </Card>

            {user?.role === 'customer' && (
              <Card className="cursor-pointer hover:shadow-lg transition-shadow">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Briefcase className="h-5 w-5" />
                    Browse Services
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-slate-600">Find and book services</p>
                </CardContent>
              </Card>
            )}

            {user?.role === 'provider' && (
              <Card className="cursor-pointer hover:shadow-lg transition-shadow">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Briefcase className="h-5 w-5" />
                    My Services
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-slate-600">Manage your service offerings</p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
