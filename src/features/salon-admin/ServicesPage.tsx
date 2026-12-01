import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { catalogueApi } from '@/api/catalogue.api';
import { salonApi } from '@/api/salon.api';
import type {
  BranchOfferingRequest,
  CreateSalonServiceRequest,
  ServiceCategoryRequest,
  UpdateSalonServiceRequest,
  UpdateServiceCategoryRequest,
} from '@/api/types';
import { userMessage } from '@/api/errors';
import Button from '@/components/ui/Button';
import { Notice, SelectField, TextField, TextAreaField } from '@/components/ui/Form';
import Spinner from '@/components/ui/Spinner';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useActiveSalon } from './ActiveSalon';

type CategoryDraft = { name: string; description: string; active: boolean };
type ServiceDraft = { serviceCategoryId: string; name: string; description: string; defaultDurationMinutes: string; active: boolean };
type OfferingDraft = { serviceId: string; price: string; durationMinutes: string; preparationBufferMinutes: string; cleanupBufferMinutes: string };
type CategorySave =
  | { kind: 'create'; body: ServiceCategoryRequest }
  | { kind: 'update'; id: string; body: UpdateServiceCategoryRequest };
type ServiceSave =
  | { kind: 'create'; body: CreateSalonServiceRequest }
  | { kind: 'update'; id: string; body: UpdateSalonServiceRequest };

const emptyCategory: CategoryDraft = { name: '', description: '', active: true };
const emptyService: ServiceDraft = { serviceCategoryId: '', name: '', description: '', defaultDurationMinutes: '30', active: true };
const emptyOffering: OfferingDraft = { serviceId: '', price: '', durationMinutes: '30', preparationBufferMinutes: '0', cleanupBufferMinutes: '0' };

export default function ServicesPage() {
  useDocumentTitle('Services');
  const { membership, salon } = useActiveSalon();
  const salonId = membership.salonBusinessId;
  const queryClient = useQueryClient();
  const [includeInactive, setIncludeInactive] = useState(false);
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [categoryDraft, setCategoryDraft] = useState<CategoryDraft>(emptyCategory);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [serviceDraft, setServiceDraft] = useState<ServiceDraft>(emptyService);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [offeringDraft, setOfferingDraft] = useState<OfferingDraft>(emptyOffering);
  const [error, setError] = useState<string | null>(null);

  const branchesQuery = useQuery({
    queryKey: ['branches', salonId],
    queryFn: () => salonApi.listBranches(salonId),
  });
  const categoriesQuery = useQuery({
    queryKey: ['service-categories', salonId, includeInactive],
    queryFn: () => catalogueApi.listCategories(salonId, includeInactive),
  });
  const servicesQuery = useQuery({
    queryKey: ['services', salonId, includeInactive],
    queryFn: () => catalogueApi.listServices(salonId, includeInactive),
  });
  const branches = branchesQuery.data ?? [];
  const activeBranches = branches.filter((branch) => branch.status === 'ACTIVE');
  const branchId = activeBranches.some((branch) => branch.id === selectedBranchId)
    ? selectedBranchId
    : activeBranches[0]?.id ?? '';
  const offeringsQuery = useQuery({
    queryKey: ['branch-offerings', salonId, branchId, includeInactive],
    queryFn: () => catalogueApi.listBranchOfferings(salonId, branchId, includeInactive),
    enabled: !!branchId,
  });
  const categories = categoriesQuery.data ?? [];
  const services = servicesQuery.data ?? [];
  const offerings = offeringsQuery.data ?? [];
  const activeServices = services.filter((service) => service.active);

  const refreshCatalogue = async () => {
    setError(null);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['service-categories', salonId] }),
      queryClient.invalidateQueries({ queryKey: ['services', salonId] }),
      queryClient.invalidateQueries({ queryKey: ['branch-offerings', salonId] }),
    ]);
  };
  const reportError = (reason: unknown) => setError(userMessage(reason, 'We could not save this catalogue change.'));

  const categorySave = useMutation({
    mutationFn: (command: CategorySave) => command.kind === 'update'
      ? catalogueApi.updateCategory(salonId, command.id, command.body)
      : catalogueApi.createCategory(salonId, command.body),
    onSuccess: async () => {
      setCategoryDraft(emptyCategory);
      setEditingCategoryId(null);
      setError(null);
      await refreshCatalogue();
    },
    onError: reportError,
  });
  const categoryDeactivate = useMutation({
    mutationFn: (id: string) => catalogueApi.deactivateCategory(salonId, id),
    onSuccess: refreshCatalogue,
    onError: reportError,
  });
  const serviceSave = useMutation({
    mutationFn: (command: ServiceSave) => command.kind === 'update'
      ? catalogueApi.updateService(salonId, command.id, command.body)
      : catalogueApi.createService(salonId, command.body),
    onSuccess: async () => {
      setServiceDraft(emptyService);
      setEditingServiceId(null);
      setError(null);
      await refreshCatalogue();
    },
    onError: reportError,
  });
  const serviceDeactivate = useMutation({
    mutationFn: (id: string) => catalogueApi.deactivateService(salonId, id),
    onSuccess: refreshCatalogue,
    onError: reportError,
  });
  const offeringSave = useMutation({
    mutationFn: ({ serviceId, body }: { serviceId: string; body: BranchOfferingRequest }) =>
      catalogueApi.saveBranchOffering(salonId, branchId, serviceId, body),
    onSuccess: async () => {
      setOfferingDraft(emptyOffering);
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ['branch-offerings', salonId, branchId] });
    },
    onError: reportError,
  });
  const offeringDeactivate = useMutation({
    mutationFn: (serviceId: string) => catalogueApi.deactivateBranchOffering(salonId, branchId, serviceId),
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ['branch-offerings', salonId, branchId] });
    },
    onError: reportError,
  });

  const saveCategory = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const body: ServiceCategoryRequest = {
      name: categoryDraft.name.trim(),
      description: categoryDraft.description.trim() || undefined,
    };
    if (!body.name) {
      setError('Enter a category name.');
      return;
    }
    categorySave.mutate(editingCategoryId
      ? { kind: 'update', id: editingCategoryId, body: { ...body, active: categoryDraft.active } }
      : { kind: 'create', body });
  };

  const saveService = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const duration = Number(serviceDraft.defaultDurationMinutes);
    if (!serviceDraft.name.trim() || !Number.isInteger(duration) || duration < 1 || duration > 1440) {
      setError('Enter a service name and a duration between 1 and 1440 minutes.');
      return;
    }
    const base = {
      serviceCategoryId: serviceDraft.serviceCategoryId || undefined,
      name: serviceDraft.name.trim(),
      description: serviceDraft.description.trim() || undefined,
      defaultDurationMinutes: duration,
    };
    serviceSave.mutate(editingServiceId
      ? { kind: 'update', id: editingServiceId, body: { ...base, active: serviceDraft.active } }
      : { kind: 'create', body: base });
  };

  const saveOffering = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const price = Number(offeringDraft.price);
    const durationMinutes = Number(offeringDraft.durationMinutes);
    const preparationBufferMinutes = Number(offeringDraft.preparationBufferMinutes);
    const cleanupBufferMinutes = Number(offeringDraft.cleanupBufferMinutes);
    if (!offeringDraft.serviceId || !Number.isFinite(price) || price < 0
      || ![durationMinutes, preparationBufferMinutes, cleanupBufferMinutes].every(Number.isInteger)
      || durationMinutes < 1 || durationMinutes > 1440
      || preparationBufferMinutes < 0 || preparationBufferMinutes > 1440
      || cleanupBufferMinutes < 0 || cleanupBufferMinutes > 1440) {
      setError('Enter a service, a valid price, and durations between 0 and 1440 minutes.');
      return;
    }
    offeringSave.mutate({
      serviceId: offeringDraft.serviceId,
      body: {
        price,
        currencyCode: salon?.defaultCurrency ?? '',
        durationMinutes,
        preparationBufferMinutes,
        cleanupBufferMinutes,
      },
    });
  };

  const loading = branchesQuery.isLoading || categoriesQuery.isLoading || servicesQuery.isLoading;
  const queryError = branchesQuery.isError || categoriesQuery.isError || servicesQuery.isError || offeringsQuery.isError;

  return (
    <div className="max-w-4xl space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl">Services</h1>
          <p className="mt-2 text-ash">Manage your service menu and branch prices.</p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={includeInactive} onChange={(event) => setIncludeInactive(event.target.checked)} />
          Show inactive
        </label>
      </header>

      {error && <Notice>{error}</Notice>}
      {queryError && <Notice>We could not load catalogue data. Please try again.</Notice>}
      {loading && <Spinner label="Loading your service catalogue" />}

      {!loading && (
        <>
          <section className="space-y-5">
            <h2 className="font-display text-2xl">Categories</h2>
            <form onSubmit={saveCategory} className="grid gap-4 bg-paper p-5 sm:grid-cols-2">
              <TextField label="Category name" maxLength={100} value={categoryDraft.name} onChange={(event) => setCategoryDraft({ ...categoryDraft, name: event.target.value })} />
              <TextField label="Description (optional)" maxLength={1000} value={categoryDraft.description} onChange={(event) => setCategoryDraft({ ...categoryDraft, description: event.target.value })} />
              {editingCategoryId && (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={categoryDraft.active} onChange={(event) => setCategoryDraft({ ...categoryDraft, active: event.target.checked })} />
                  Active
                </label>
              )}
              <div className="flex items-center gap-3 sm:col-span-2">
                <Button type="submit" disabled={categorySave.isPending}>{categorySave.isPending ? 'Saving…' : editingCategoryId ? 'Save category' : 'Add category'}</Button>
                {editingCategoryId && <Button variant="outline" onClick={() => { setEditingCategoryId(null); setCategoryDraft(emptyCategory); }}>Cancel</Button>}
              </div>
            </form>
            <ul className="divide-y divide-line bg-paper">
              {categories.map((category) => (
                <li key={category.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                  <div>
                    <p className="font-medium">{category.name} {!category.active && <span className="text-xs text-ash">(inactive)</span>}</p>
                    {category.description && <p className="mt-1 text-sm text-ash">{category.description}</p>}
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => { setCategoryDraft({ name: category.name, description: category.description ?? '', active: category.active }); setEditingCategoryId(category.id); }}>Edit</Button>
                    {category.active && <Button variant="outline" disabled={categoryDeactivate.isPending} onClick={() => categoryDeactivate.mutate(category.id)}>Deactivate</Button>}
                  </div>
                </li>
              ))}
              {categories.length === 0 && <li className="p-4 text-sm text-ash">No categories found.</li>}
            </ul>
          </section>

          <section className="space-y-5">
            <h2 className="font-display text-2xl">Service menu</h2>
            <form onSubmit={saveService} className="grid gap-4 bg-paper p-5 sm:grid-cols-2">
              <TextField label="Service name" maxLength={150} value={serviceDraft.name} onChange={(event) => setServiceDraft({ ...serviceDraft, name: event.target.value })} />
              <SelectField label="Category" value={serviceDraft.serviceCategoryId} onChange={(event) => setServiceDraft({ ...serviceDraft, serviceCategoryId: event.target.value })}>
                <option value="">Uncategorised</option>
                {categories.filter((category) => category.active).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </SelectField>
              <TextAreaField label="Description (optional)" maxLength={2000} value={serviceDraft.description} onChange={(event) => setServiceDraft({ ...serviceDraft, description: event.target.value })} />
              <TextField label="Default duration (minutes)" type="number" min={1} max={1440} value={serviceDraft.defaultDurationMinutes} onChange={(event) => setServiceDraft({ ...serviceDraft, defaultDurationMinutes: event.target.value })} />
              {editingServiceId && (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={serviceDraft.active} onChange={(event) => setServiceDraft({ ...serviceDraft, active: event.target.checked })} />
                  Active
                </label>
              )}
              <div className="flex items-center gap-3 sm:col-span-2">
                <Button type="submit" disabled={serviceSave.isPending}>{serviceSave.isPending ? 'Saving…' : editingServiceId ? 'Save service' : 'Add service'}</Button>
                {editingServiceId && <Button variant="outline" onClick={() => { setEditingServiceId(null); setServiceDraft(emptyService); }}>Cancel</Button>}
              </div>
            </form>
            <ul className="divide-y divide-line bg-paper">
              {services.map((service) => (
                <li key={service.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                  <div>
                    <p className="font-medium">{service.name} {!service.active && <span className="text-xs text-ash">(inactive)</span>}</p>
                    <p className="mt-1 text-sm text-ash">
                      {categories.find((category) => category.id === service.serviceCategoryId)?.name ?? 'Uncategorised'}
                      {' · '}{service.defaultDurationMinutes} min
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => {
                      setServiceDraft({
                        serviceCategoryId: service.serviceCategoryId ?? '',
                        name: service.name,
                        description: service.description ?? '',
                        defaultDurationMinutes: String(service.defaultDurationMinutes),
                        active: service.active,
                      });
                      setEditingServiceId(service.id);
                    }}>Edit</Button>
                    {service.active && <Button variant="outline" disabled={serviceDeactivate.isPending} onClick={() => serviceDeactivate.mutate(service.id)}>Deactivate</Button>}
                  </div>
                </li>
              ))}
              {services.length === 0 && <li className="p-4 text-sm text-ash">No services found.</li>}
            </ul>
          </section>

          <section className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl">Branch pricing</h2>
                <p className="mt-1 text-sm text-ash">Prices must use {salon?.defaultCurrency ?? 'the salon default currency'}.</p>
              </div>
              <SelectField label="Branch" value={branchId} onChange={(event) => setSelectedBranchId(event.target.value)} disabled={activeBranches.length === 0}>
                {activeBranches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
              </SelectField>
            </div>
            {activeBranches.length === 0 ? (
              <Notice tone="info">Add an active branch before setting branch prices.</Notice>
            ) : (
              <>
                <form onSubmit={saveOffering} className="grid gap-4 bg-paper p-5 sm:grid-cols-2">
                  <SelectField label="Service" value={offeringDraft.serviceId} onChange={(event) => setOfferingDraft({ ...offeringDraft, serviceId: event.target.value })}>
                    <option value="">Choose a service</option>
                    {activeServices.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}
                  </SelectField>
                  <TextField label={`Price (${salon?.defaultCurrency ?? ''})`} type="number" min={0} step="0.01" value={offeringDraft.price} onChange={(event) => setOfferingDraft({ ...offeringDraft, price: event.target.value })} />
                  <TextField label="Duration (minutes)" type="number" min={1} max={1440} value={offeringDraft.durationMinutes} onChange={(event) => setOfferingDraft({ ...offeringDraft, durationMinutes: event.target.value })} />
                  <TextField label="Preparation buffer (minutes)" type="number" min={0} max={1440} value={offeringDraft.preparationBufferMinutes} onChange={(event) => setOfferingDraft({ ...offeringDraft, preparationBufferMinutes: event.target.value })} />
                  <TextField label="Cleanup buffer (minutes)" type="number" min={0} max={1440} value={offeringDraft.cleanupBufferMinutes} onChange={(event) => setOfferingDraft({ ...offeringDraft, cleanupBufferMinutes: event.target.value })} />
                  <div className="flex items-center"><Button type="submit" disabled={!branchId || activeServices.length === 0 || offeringSave.isPending}>{offeringSave.isPending ? 'Saving…' : 'Save branch price'}</Button></div>
                </form>
                {offeringsQuery.isLoading ? <Spinner label="Loading branch prices" /> : (
                  <ul className="divide-y divide-line bg-paper">
                    {offerings.map((offering) => {
                      const service = services.find((item) => item.id === offering.serviceId);
                      return (
                        <li key={offering.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                          <div>
                            <p className="font-medium">{service?.name ?? 'Inactive service'} {!offering.active && <span className="text-xs text-ash">(inactive)</span>}</p>
                            <p className="mt-1 text-sm text-ash">
                              {offering.price} {offering.currencyCode} · {offering.durationMinutes} min
                              {' · Prep '}{offering.preparationBufferMinutes} min · Cleanup {offering.cleanupBufferMinutes} min
                            </p>
                          </div>
                          <div className="flex gap-2">
                            {service?.active && (
                              <Button variant="outline" onClick={() => setOfferingDraft({
                                serviceId: service.id,
                                price: String(offering.price),
                                durationMinutes: String(offering.durationMinutes),
                                preparationBufferMinutes: String(offering.preparationBufferMinutes),
                                cleanupBufferMinutes: String(offering.cleanupBufferMinutes),
                              })}>Edit</Button>
                            )}
                            {offering.active && <Button variant="outline" disabled={offeringDeactivate.isPending} onClick={() => offeringDeactivate.mutate(offering.serviceId)}>Deactivate</Button>}
                          </div>
                        </li>
                      );
                    })}
                    {offerings.length === 0 && <li className="p-4 text-sm text-ash">No branch prices configured yet.</li>}
                  </ul>
                )}
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}
